<script lang="ts">
  // Digital › DMR contacts (chapter 28b, DMR-1): the radio's DMR contacts and talkgroups (what 19), up to 256 places
  // (indices 0-255). Each has a kind (private contact or talkgroup), a 24-bit ID and a name of 1-16 printable
  // characters; Console adds them in the first free place, edits them and clears them with an empty record.
  import ListPage from "../components/ListPage.svelte";
  import ListDetail from "../components/ListDetail.svelte";
  import { dmrContacts, type DmrContactItem } from "../lists.svelte";
  import { loadCore, type DmrContact } from "../core";

  let coreUp = $state(false);
  void loadCore().then(() => (coreUp = true));

  const items = $derived(dmrContacts.items as DmrContactItem[]);
  let search = $state("");
  const shown = $derived.by(() => {
    const q = search.trim().toLowerCase();
    return items.filter((c) => !q || `${c.name} ${c.id} ${c.kind === 1 ? "talkgroup" : "private"}`.toLowerCase().includes(q));
  });
  let picked = $state<string | null>(null);
  let notice = $state<{ text: string; undo: boolean } | null>(null);
  const kindName = (k: number) => (k === 1 ? "Talkgroup" : k === 0 ? "Private" : `Kind ${k}`);
  const problem = (c: DmrContactItem) => dmrContacts.problem(c);
  const baseOf = (index: number) => (dmrContacts.base as DmrContactItem[] | null)?.find((c: DmrContactItem) => c.index === index);
  const sameContact = (a?: DmrContactItem, b?: DmrContactItem) =>
    (!a && !b) || (!!a && !!b && a.kind === b.kind && a.id === b.id && a.name === b.name);
  const rowClass = (c: DmrContactItem) => {
    const b = baseOf(c.index);
    if (sameContact(b, c)) return "";
    return !b ? "added" : "changed";
  };

  function add() {
    const i = dmrContacts.add();
    if (i === null) {
      notice = { text: `The radio holds ${dmrContacts.end} DMR contacts: delete one first.`, undo: false };
      return;
    }
    search = "";
    picked = String(i);
    queueMicrotask(() => document.querySelector<HTMLInputElement>("input[aria-label='DMR contact name']")?.select());
  }

  function remove(c: DmrContactItem) {
    dmrContacts.remove(c.index);
    notice = { text: `Deleted ${kindName(c.kind).toLowerCase()} "${c.name}" (place ${c.index + 1}).`, undo: true };
  }

  function setKind(c: DmrContactItem, kind: number) {
    dmrContacts.edit(c.index, { kind, id: c.id, name: c.name });
  }
  function setId(c: DmrContactItem, raw: string) {
    const v = Number(raw.trim());
    const id = Number.isFinite(v) && v >= 0 && v <= 0xffffffff ? Math.trunc(v) : 0;
    dmrContacts.edit(c.index, { kind: c.kind, id, name: c.name });
  }
  function setName(c: DmrContactItem, name: string) {
    dmrContacts.edit(c.index, { kind: c.kind, id: c.id, name });
  }
</script>

<ListPage store={dmrContacts} label="DMR contacts" files={false} bind:notice>
  {#snippet find()}
    <input type="search" placeholder="Find a contact" aria-label="Find a DMR contact" bind:value={search} />
  {/snippet}
  {#if coreUp}
  <ListDetail
    title="DMR contacts"
    count={`${items.length}/${dmrContacts.end}`}
    items={shown}
    id={(c) => String(c.index)}
    bind:picked
    detailLabel={(c) => c.name || `Contact ${c.index + 1}`}
    {rowClass}
    add={add}
    addDisabled={items.length >= dmrContacts.end}
    addTitle="A new talkgroup contact in the first free place"
    empty={search ? "No contact matches." : dmrContacts.base ? "No DMR contacts yet: add one." : "Read the radio to see its DMR contacts, or add one."}
    pick="Choose a contact."
  >
    {#snippet row(c)}
      <span class="num">{c.index + 1}</span>
      <span class="nm">{c.name || "(no name)"}</span>
      {#if problem(c)}<span class="warn" title={problem(c)}>!</span>{/if}
      <span class="side">{kindName(c.kind)}</span>
      <span class="side mono">{c.id >= 0 ? c.id : ""}</span>
    {/snippet}
    {#snippet header(c)}
      <button class="btn danger" aria-label={`Delete contact ${c.name}`} title="Delete this contact (undoable)" onclick={() => remove(c)}>Delete</button>
    {/snippet}
    {#snippet detail(c)}
      {#if problem(c)}<p class="problem" role="alert">{problem(c)}</p>{/if}
      {#key c.index}
        <div class="form">
          <label>
            <span>Type</span>
            <select value={c.kind} onchange={(e) => setKind(c, Number(e.currentTarget.value))} aria-label="DMR contact kind">
              <option value={0}>Private contact</option>
              <option value={1}>Talkgroup</option>
            </select>
          </label>
          <label>
            <span>ID</span>
            <input
              class="mono"
              inputmode="numeric"
              value={c.id}
              onchange={(e) => setId(c, e.currentTarget.value)}
              aria-label="DMR contact ID"
              placeholder="1 to 16777215"
            />
          </label>
          <label>
            <span>Name</span>
            <input
              value={c.name}
              maxlength="16"
              onchange={(e) => setName(c, e.currentTarget.value)}
              aria-label="DMR contact name"
              placeholder="e.g. TG 91"
            />
          </label>
        </div>
      {/key}
      <p class="sub small">Type: a private contact (0) or a talkgroup (1). ID: 24 bits (0 to 16777215). Name: 1 to 16 printable characters.</p>
      <p class="sub small">Place {c.index + 1} of {dmrContacts.end} (what 19, index {c.index}). Deleting writes an empty record.</p>
    {/snippet}
  </ListDetail>
  {/if}
</ListPage>

<style>
  .problem {
    margin: 10px 0 0;
    padding: 6px 10px;
    border: 1px solid var(--red);
    border-radius: 6px;
    color: var(--red);
  }
  .form {
    display: grid;
    grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1.6fr);
    gap: 10px;
    margin-top: 12px;
  }
  @container (max-width: 480px) {
    .form {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  label {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }
  label > span {
    color: var(--sub);
    font-size: 11px;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  input,
  select {
    height: 32px;
    padding: 0 8px;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--bg);
    color: var(--text);
    font: inherit;
    min-width: 0;
  }
  .mono {
    font-family: "JetBrains Mono", monospace;
  }
  .small {
    font-size: 12px;
    margin: 6px 0 0;
  }
  .btn.danger {
    color: var(--red);
  }
  .btn.danger:hover:not(:disabled) {
    border-color: var(--red);
  }
</style>
