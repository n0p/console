<script lang="ts">
  // Digital › DMR channels (chapter 28b, DMR-1): the per-channel DMR table (what 18), by channel number. Each
  // channel shows its own entry (colour code, timeslot, talkgroup) or the radio's DMR defaults; editing creates or
  // changes the entry, "Use defaults" clears it (an empty record). Channels read in Channels & Zones are listed
  // beside the entries, and any channel number can be added by hand.
  import ListPage from "../components/ListPage.svelte";
  import ListDetail from "../components/ListDetail.svelte";
  import { dmrChannels } from "../lists.svelte";
  import { channels } from "../channels.svelte";
  import { settings } from "../settings.svelte";
  import { radio } from "../radio.svelte";
  import { loadCore, type Channel, type DmrChannel } from "../core";

  /** A number typed in a record field: a u32 or 0 when it isn't one (the check says why 0 is too low). */
  const uint = (raw: string) => {
    const n = Number(raw.trim());
    return Number.isFinite(n) && n >= 0 && n <= 0xffffffff ? Math.trunc(n) : 0;
  };

  let coreUp = $state(false);
  void loadCore().then(() => (coreUp = true));
  // The channels' names and numbers come from Channels & Zones: read them once on connect if not read yet, so
  // every channel shows its entry or the radio's defaults.
  let askedChannels = false;
  $effect(() => {
    if (radio.phase === "connected" && channels.ready && !channels.base && !channels.table.channels.length && !askedChannels) {
      askedChannels = true;
      void channels.read();
    }
    if (radio.phase !== "connected") askedChannels = false;
  });

  /** The radio's DMR defaults as Radio Settings shows them (Digital group); 1/1/1 until read. */
  const defaults = $derived.by(() => {
    const g = settings.view?.groups.find((x) => x.path === "digital");
    const num = (id: string, fallback: number) => {
      const v = g?.items.find((i) => i.id === id)?.value;
      const n = Number(v);
      return v !== undefined && v !== "" && Number.isFinite(n) ? n : fallback;
    };
    return { cc: num("digital.dmr_cc", 1), ts: num("digital.dmr_ts", 1), tg: num("digital.dmr_tg", 1) };
  });

  type Row = { num: number; entry?: DmrChannel; channel?: Channel; name: string };
  const rows = $derived.by<Row[]>(() => {
    const chans = new Map<number, Channel>();
    for (const c of channels.table.channels as Channel[]) chans.set(c.number - 1, c);
    const entries = dmrChannels.items as DmrChannel[];
    const nums = new Set<number>([...chans.keys(), ...entries.map((e: DmrChannel) => e.num)]);
    return [...nums].sort((a, b) => a - b).map((num) => {
      const channel = chans.get(num);
      const entry = entries.find((e: DmrChannel) => e.num === num);
      return { num, channel, entry, name: channel?.name ?? "" };
    });
  });

  let search = $state("");
  let newNum = $state("");
  const shown = $derived.by(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => !q || `${r.num + 1} ${r.name}`.toLowerCase().includes(q));
  });
  let picked = $state<string | null>(null);
  let notice = $state<{ text: string; undo: boolean } | null>(null);
  const used = $derived((dmrChannels.items as DmrChannel[]).length);
  const problem = (r: Row) => (r.entry ? dmrChannels.problem(r.entry) : undefined);
  const baseOf = (num: number) => (dmrChannels.base as DmrChannel[] | null)?.find((e: DmrChannel) => e.num === num);
  const sameEntry = (a?: DmrChannel, b?: DmrChannel) => (!a && !b) || (!!a && !!b && a.cc === b.cc && a.ts === b.ts && a.tg === b.tg);
  const rowClass = (r: Row) => {
    const b = baseOf(r.num);
    if (sameEntry(b, r.entry)) return "";
    return !b && r.entry ? "added" : "changed";
  };

  function add(e: Event) {
    e.preventDefault();
    const n = Number(newNum);
    if (!Number.isInteger(n) || n < 1 || n > dmrChannels.end) {
      notice = { text: `Channel numbers are 1 to ${dmrChannels.end}.`, undo: false };
      return;
    }
    dmrChannels.edit(n - 1, defaults);
    picked = String(n - 1);
    newNum = "";
    search = "";
  }

  function clear(r: Row) {
    dmrChannels.clear(r.num);
    notice = { text: `Cleared the DMR entry for channel ${r.num + 1}: the radio's defaults apply.`, undo: true };
  }
</script>

<ListPage store={dmrChannels} label="DMR channels" files={false} bind:notice>
  {#snippet find()}
    <input type="search" placeholder="Find a channel" aria-label="Find a DMR channel" bind:value={search} />
    <form class="add" onsubmit={add}>
      <input
        class="mono"
        type="number"
        min="1"
        max={dmrChannels.end}
        placeholder="Channel #"
        aria-label="Channel number to add"
        bind:value={newNum}
      />
      <button class="btn quiet" type="submit" title="Add a DMR entry for this channel number">+ Entry</button>
    </form>
  {/snippet}
  {#if coreUp}
  <ListDetail
    title="DMR channels"
    count={`${used} ${used === 1 ? "entry" : "entries"}`}
    items={shown}
    id={(r) => String(r.num)}
    bind:picked
    detailLabel={(r) => `Channel ${r.num + 1}${r.name ? ` · ${r.name}` : ""}`}
    {rowClass}
    empty={search ? "No channel matches." : dmrChannels.base ? "No DMR entries yet: add one by channel number, or edit a DMR channel in Channels & Zones." : "Read the radio to see its DMR channel entries."}
    pick="Choose a channel."
  >
    {#snippet row(r)}
      <span class="num">{r.num + 1}</span>
      <span class="nm">{r.name || (r.channel ? "(no name)" : "DMR entry")}</span>
      {#if problem(r)}<span class="warn" title={problem(r)}>!</span>{/if}
      {#if r.entry}
        <span class="side mono">CC {r.entry.cc} · TS {r.entry.ts} · TG {r.entry.tg}</span>
      {:else}
        <span class="side">defaults</span>
      {/if}
    {/snippet}
    {#snippet header(r)}
      <button
        class="btn danger"
        disabled={!r.entry}
        aria-label={`Clear DMR entry for channel ${r.num + 1}`}
        title="Clear this channel's DMR entry (back to the radio's defaults; undoable)"
        onclick={() => clear(r)}
        >Use defaults</button
      >
    {/snippet}
    {#snippet detail(r)}
      {@const d = r.entry ?? { num: r.num, ...defaults }}
      {#if problem(r)}<p class="problem" role="alert">{problem(r)}</p>{/if}
      {#key r.num}
        <div class="form">
          <label>
            <span>Colour code</span>
            <select
              value={d.cc}
              onchange={(e) => dmrChannels.edit(r.num, { cc: Number(e.currentTarget.value), ts: d.ts, tg: d.tg })}
              aria-label="DMR colour code"
            >
              {#each Array.from({ length: 16 }, (_, n) => n) as n (n)}<option value={n}>{n}</option>{/each}
            </select>
          </label>
          <label>
            <span>Timeslot</span>
            <select
              value={d.ts}
              onchange={(e) => dmrChannels.edit(r.num, { cc: d.cc, ts: Number(e.currentTarget.value), tg: d.tg })}
              aria-label="DMR timeslot"
            >
              <option value={1}>1</option>
              <option value={2}>2</option>
            </select>
          </label>
          <label>
            <span>Talkgroup</span>
            <input
              class="mono"
              inputmode="numeric"
              value={d.tg}
              onchange={(e) => dmrChannels.edit(r.num, { cc: d.cc, ts: d.ts, tg: uint(e.currentTarget.value) })}
              aria-label="DMR talkgroup"
              placeholder="1 to 16777215"
            />
          </label>
        </div>
      {/key}
      <p class="sub small">
        {#if r.entry}
          This channel's own DMR entry (what 18, index {r.num}). Clearing it sends an empty record; the radio then uses the DMR defaults.
        {:else}
          No entry: the radio's DMR defaults apply (CC {defaults.cc}, TS {defaults.ts}, TG {defaults.tg}). Editing creates this channel's entry.
        {/if}
      </p>
      <p class="sub small">Colour code 0–15, timeslot 1 or 2, talkgroup 1–16777215. On the radio: DMR › DMR channels (MENU 0 3 10, hold MENU).</p>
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
  .add {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .add input {
    width: 8.5em;
    height: 30px;
    padding: 0 6px;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--bg);
    color: var(--text);
    font: inherit;
  }
  .form {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.4fr);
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
