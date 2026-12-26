import { buildItemSet, type ReportBuild } from '../storage/report-build';
import { updateItemSetSelection } from '../storage/item-set-preference';
import {
  itemSetJSON,
  itemSetUnsupportedCount,
  loadItemSets,
  MAX_ITEM_SET_BYTES,
  parseItemSet,
  saveItemSets,
  type ItemSet,
  type SavedItemSet,
} from '../storage/item-sets';
import { itemSetEditorMarkup, mountItemSetEditor } from './item-set-editor';

export const itemSetManagerMarkup = `
  <div class="item-set-manager">
    <div class="item-set-library">
    <button class="primary-button" type="button" data-create-set>Create item set</button>
    <button class="menu-button" type="button" data-inventory-set hidden>Use current inventory</button>
    <button class="menu-button" type="button" data-import-set-file>Choose JSON file</button>
    <input type="file" accept=".json,application/json" aria-label="Item set file" hidden>
    <label for="item-set-json">Or paste item set JSON</label>
    <textarea id="item-set-json" rows="3" spellcheck="false" autocomplete="off"></textarea>
    <button class="menu-button" type="button" data-import-set-text>Import pasted JSON</button>
    <h3>Saved item sets</h3>
    <ul class="item-set-list" aria-label="Saved item sets"></ul>
    <button class="menu-button" data-action="back">Back to pause menu</button>
    </div>
    ${itemSetEditorMarkup}
    <p class="practice-note item-set-status" role="status"></p>
  </div>
`;

function downloadItemSet(set: ItemSet) {
  const url = URL.createObjectURL(new Blob([itemSetJSON(set)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${set.title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').replace(/[. ]+$/g, '') || 'item-set'}.json`;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}

export function mountItemSetManager(
  dialog: HTMLElement,
  applies: (set: ItemSet) => boolean,
  currentBuild: (ReportBuild & { title: string }) | null
): void {
  const panel = dialog.querySelector<HTMLElement>('.item-set-manager')!;
  const list = panel.querySelector('ul')!;
  const status = panel.querySelector<HTMLElement>('[role="status"]')!;
  const input = panel.querySelector<HTMLInputElement>('input[type="file"]')!;
  const text = panel.querySelector('textarea')!;
  const choose = panel.querySelector<HTMLButtonElement>('[data-import-set-file]')!;
  const paste = panel.querySelector<HTMLButtonElement>('[data-import-set-text]')!;
  const create = panel.querySelector<HTMLButtonElement>('[data-create-set]')!;
  const library = panel.querySelector<HTMLElement>('.item-set-library')!;
  const editor = panel.querySelector<HTMLElement>('[data-set-editor]')!;
  text.maxLength = MAX_ITEM_SET_BYTES;
  let selection = 0;
  let sets: SavedItemSet[];
  let editKey: string | null = null;
  let returnTo: HTMLButtonElement = create;

  const detail = (set: SavedItemSet) => {
    const unavailable = itemSetUnsupportedCount(set);
    return [
      set.authored ? 'Created here' : 'Imported · read-only',
      applies(set) ? 'Available in this match' : 'Not for this champion, map, or mode',
      unavailable ? `${unavailable} unavailable ${unavailable === 1 ? 'entry' : 'entries'}` : '',
    ]
      .filter(Boolean)
      .join(' · ');
  };
  const announce = (message: string) => {
    status.textContent = message;
  };
  const report = (error: unknown) => {
    announce(error instanceof Error ? error.message : 'The item set could not be updated.');
  };
  const closeEditor = () => {
    editor.hidden = true;
    library.hidden = false;
    (returnTo.isConnected ? returnTo : create).focus();
    editKey = null;
  };
  const openEditor = mountItemSetEditor(
    editor,
    (set) => {
      const next = loadItemSets();
      const key = itemSetJSON(set);
      const index =
        editKey === null
          ? next.length
          : next.findIndex((entry) => entry.authored && itemSetJSON(entry) === editKey);
      if (index < 0)
        throw new Error(
          'This item set changed elsewhere. Cancel and reopen it before editing again.'
        );
      if (next.some((entry, i) => i !== index && itemSetJSON(entry) === key))
        throw new Error('This item set is already saved.');
      const previous = next[index];
      next[index] = { ...set, authored: true };
      saveItemSets(next);
      if (previous) updateItemSetSelection(previous, set);
      sets = next;
      render();
      returnTo = list.children[index].querySelector<HTMLButtonElement>('[data-edit-set]')!;
      closeEditor();
      announce(`Saved “${set.title}”. ${detail(next[index])}.`);
    },
    () => {
      closeEditor();
      announce('Changes discarded.');
    },
    announce
  );
  const startEditing = (button: HTMLButtonElement, set?: SavedItemSet) => {
    selection++;
    returnTo = button;
    // Only an existing, locally authored set has a library entry to replace.
    editKey = set?.authored ? itemSetJSON(set) : null;
    announce('');
    library.hidden = true;
    dialog.scrollTop = 0;
    openEditor(set);
  };
  create.onclick = () => startEditing(create);

  const render = () => {
    list.replaceChildren();
    list.hidden = sets.length === 0;
    for (const [index, set] of sets.entries()) {
      const row = list.appendChild(document.createElement('li'));
      const label = row.appendChild(document.createElement('div'));
      const title = label.appendChild(document.createElement('strong'));
      title.textContent = set.title;
      title.dir = 'auto';
      label.appendChild(document.createElement('small')).textContent = detail(set);
      const actions = row.appendChild(document.createElement('div'));
      actions.className = 'item-set-actions';
      const action = (verb: string) => {
        const button = actions.appendChild(document.createElement('button'));
        button.type = 'button';
        button.className = 'menu-button';
        button.textContent = verb;
        button.setAttribute('aria-label', `${verb} ${set.title}`);
        return button;
      };
      if (set.authored) {
        const edit = action('Edit');
        edit.dataset.editSet = '';
        edit.onclick = () => startEditing(edit, set);
        action('Download').onclick = () => downloadItemSet(set);
      }
      const remove = action('Remove');
      remove.dataset.removeSet = '';
      remove.onclick = () => {
        try {
          const current = loadItemSets();
          const key = itemSetJSON(set);
          const next = current.filter(
            (entry) => itemSetJSON(entry) !== key || entry.authored !== set.authored
          );
          saveItemSets(next);
          if (next.length < current.length) updateItemSetSelection(set, null);
          sets = next;
          render();
          const buttons = list.querySelectorAll<HTMLButtonElement>('[data-remove-set]');
          (buttons[index] ?? buttons[index - 1] ?? choose).focus();
          announce(`Removed “${set.title}”.`);
        } catch (error) {
          report(error);
        }
      };
    }
  };

  try {
    sets = loadItemSets();
  } catch (error) {
    console.warn('Could not read saved item sets.', error);
    status.textContent = 'Saved item sets could not be read. No changes were made.';
    create.disabled = choose.disabled = paste.disabled = text.disabled = true;
    list.hidden = true;
    return;
  }
  if (currentBuild) {
    const fromInventory = panel.querySelector<HTMLButtonElement>('[data-inventory-set]')!;
    fromInventory.hidden = false;
    fromInventory.onclick = () => {
      try {
        const titles = new Set(sets.map((set) => set.title.toLowerCase()));
        let title = currentBuild.title;
        for (let n = 2; titles.has(title.toLowerCase()); n++) title = `${currentBuild.title} ${n}`;
        startEditing(fromInventory, buildItemSet(title, currentBuild, 'Current inventory'));
        editor.querySelector<HTMLInputElement>('[data-set-name]')!.select();
      } catch (error) {
        report(error);
      }
    };
  }
  status.textContent = sets.length ? '' : 'No item sets saved in this browser.';
  render();

  const save = (json: string) => {
    const set = parseItemSet(json);
    const current = loadItemSets();
    const key = itemSetJSON(set);
    if (current.some((entry) => itemSetJSON(entry) === key))
      throw new Error('This item set is already saved.');
    const next = [...current, set];
    saveItemSets(next);
    sets = next;
    render();
    status.textContent = `Imported “${set.title}”. ${detail(set)}.`;
  };
  paste.onclick = () => {
    selection++;
    try {
      save(text.value);
      text.value = '';
    } catch (error) {
      report(error);
    }
  };
  choose.onclick = () => input.click();
  input.onchange = async () => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const request = ++selection;
    status.textContent = 'Reading item set…';
    try {
      if (file.size > MAX_ITEM_SET_BYTES)
        throw new Error('Item set JSON is too large (maximum 64 KB).');
      const json = await file.text();
      if (!dialog.isConnected || request !== selection) return;
      save(json);
    } catch (error) {
      if (dialog.isConnected && request === selection) report(error);
    }
  };
}
