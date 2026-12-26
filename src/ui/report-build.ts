import { championProfile } from '../content/champion-profiles';
import { MAX_ITEM_SET_NAME } from '../storage/item-sets';
import type { MatchResult } from '../storage/match-history';
import { saveReportBuild } from '../storage/report-build';
import './report-build.css';

type Member = MatchResult['blue'][number];

export function mountBuildSaving(panel: HTMLElement, members: Member[], duration: string) {
  // Keep the form next to the selected inventory, including in one-column reports.
  const editor = document.createElement('tr');
  editor.className = 'report-build-editor';
  editor.innerHTML = `
    <td colspan="3">
      <form aria-label="Save build as item set">
        <label>Item set name<input type="text" maxlength="${MAX_ITEM_SET_NAME}" dir="auto" autocomplete="off"></label>
        <button type="submit">Save set</button>
        <button type="button">Cancel</button>
        <small>For all champions in practice and 5v5 on this browser.</small>
      </form>
      <span role="status"></span>
    </td>`;
  const form = editor.querySelector('form')!;
  const name = form.querySelector('input')!;
  const message = editor.querySelector('span')!;
  let active: HTMLButtonElement | null = null;

  function close(restoreFocus: boolean) {
    editor.remove();
    active?.setAttribute('aria-expanded', 'false');
    if (restoreFocus) active?.focus();
    active = null;
  }
  form.querySelector<HTMLButtonElement>('button[type="button"]')!.onclick = () => close(true);
  editor.onkeydown = (event) => {
    if (event.key !== 'Escape' || event.isComposing) return;
    event.preventDefault();
    event.stopPropagation();
    close(true);
  };
  name.oninput = () => {
    name.removeAttribute('aria-invalid');
    message.textContent = '';
  };

  panel.querySelectorAll<HTMLTableCellElement>('td.report-set').forEach((cell, index) => {
    const { champion, inventory } = members[index];
    if (!inventory.some(Boolean)) return;
    const label = championProfile(champion).name;
    const trigger = cell.appendChild(document.createElement('button'));
    trigger.type = 'button';
    trigger.textContent = 'Save';
    trigger.title = `Save ${label} build as item set`;
    trigger.setAttribute('aria-label', trigger.title);
    trigger.setAttribute('aria-expanded', 'false');
    trigger.onclick = () => {
      const cancel = active === trigger;
      close(false);
      if (cancel) return;
      active = trigger;
      trigger.setAttribute('aria-expanded', 'true');
      name.value = `${label} · ${duration}`;
      name.removeAttribute('aria-invalid');
      message.textContent = '';
      form.hidden = false;
      cell.closest('tr')!.after(editor);
      editor.scrollIntoView({ block: 'nearest' });
      name.focus({ preventScroll: true });
      name.select();
      form.onsubmit = (event) => {
        event.preventDefault();
        try {
          const set = saveReportBuild(name.value, members[index]);
          form.hidden = true;
          message.textContent = `Saved “${set.title}”. Find it in the shop under Item Sets.`;
          trigger.focus();
        } catch (error) {
          message.textContent =
            error instanceof Error ? error.message : 'Could not save this build.';
          name.setAttribute('aria-invalid', 'true');
          name.focus();
          editor.scrollIntoView({ block: 'nearest' });
        }
      };
    };
  });
  return () => close(false);
}
