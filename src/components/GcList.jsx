import Icon from './Icon.jsx';
import GcRow from './GcRow.jsx';

export const NO_FILTERS = { q: '', version: 'all', province: 'all', status: 'all', pick: 'all' };

export default function GcList({
  items, total, filters, onFilters, provinces, versionCounts, live, naming, locked, automation, busy,
  open, onToggle, summary,
  onSelect, onNewRound, onGetNames, onSync, syncing, onPatch, onRemove, onEdit, onOpen, onResend,
}) {
  const set = patch => onFilters({ ...filters, ...patch });
  const active = JSON.stringify(filters) !== JSON.stringify(NO_FILTERS);
  const unnamed = items.filter(v => !v.name && v.link).length;
  // Select all / none only touch the GCs you can see.
  const ids = new Set(items.map(v => v.id));

  return (
    <section className={'card list-card acc' + (open ? ' open' : '')} id="lista">
      <button type="button" className="acc-head" aria-expanded={open} aria-controls="gc-panel" onClick={onToggle}>
        <span className="acc-title">Your GCs <span className="mute count-pill">{active ? `${items.length} of ${total}` : total}</span></span>
        <span className="acc-sum">{summary}</span>
        <span className="chev" aria-hidden="true">{open ? 'Hide' : 'Show all'}<i /></span>
      </button>
      {open && <div id="gc-panel" className="acc-body">
      <div className="head">
        <div className="search">
          <Icon name="search" size={16} />
          <input type="search" value={filters.q} onChange={e => set({ q: e.target.value })} placeholder="Search name, province, version…" aria-label="Search GCs" />
        </div>

        <div className="filters" role="group" aria-label="Filter the list">
          <label>Version
            <select value={filters.version} onChange={e => set({ version: e.target.value })}>
              <option value="all">All ({versionCounts.all})</option>
              <option value="V1">V1 ({versionCounts.V1})</option>
              <option value="V2">V2 ({versionCounts.V2})</option>
            </select>
          </label>
          <label>Province
            <select value={filters.province} onChange={e => set({ province: e.target.value })}>
              <option value="all">All provinces</option>
              {provinces.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
          <label>Status
            <select value={filters.status} onChange={e => set({ status: e.target.value })}>
              <option value="all">Any</option>
              <option value="todo">Not sent yet</option>
              <option value="sent">Sent</option>
              <option value="failed">Failed / skipped</option>
              <option value="nolink">No link yet</option>
            </select>
          </label>
          <label>Selection
            <select value={filters.pick} onChange={e => set({ pick: e.target.value })}>
              <option value="all">Any</option>
              <option value="selected">Selected</option>
              <option value="unselected">Not selected</option>
            </select>
          </label>
        </div>
        {active && <p className="mute scope-note"><Icon name="filter" size={14} /> The send buttons only use the GCs shown here. <button type="button" className="plain linklike" onClick={() => onFilters(NO_FILTERS)}>Clear filters</button></p>}

        <div className="row tools-row">
          {automation && <button type="button" className="plain" onClick={onSync} disabled={syncing || !!busy}><Icon name="refresh" size={14} />{syncing ? 'Reading…' : 'Sync sheet'}</button>}
          {automation && unnamed > 0 && <button type="button" className="plain" onClick={onGetNames} disabled={!!busy}>Get GC names</button>}
          <button type="button" className="plain" onClick={() => onSelect(true, ids)}>Select all</button>
          <button type="button" className="plain" onClick={() => onSelect(false, ids)}>Select none</button>
          <button type="button" className="new-round" onClick={onNewRound} disabled={locked}>New round</button>
        </div>
      </div>
      {!total ? <p className="empty">No GCs yet. Use <b>Add GCs</b> at the top: sync your sheet, collect them from Messenger, or paste links.</p>
        : !items.length ? <p className="empty">No GC matches these filters.</p> : null}
      <ul className="list">
        {items.map(v => (
          <GcRow
            key={v.id}
            v={v}
            live={live[v.id]}
            naming={naming[v.id]}
            locked={locked}
            onPatch={p => onPatch(v.id, p)}
            onRemove={() => onRemove(v.id)}
            onEdit={() => onEdit(v)}
            onOpen={onOpen}
            onResend={() => onResend(v)}
            canResend={automation && !busy}
          />
        ))}
      </ul>
      </div>}
    </section>
  );
}
