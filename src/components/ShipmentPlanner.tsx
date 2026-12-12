import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import {
  createShipmentModel, emptyShipmentSelection, graphNodeHeight, graphNodeWidth,
  layoutShipmentGraph, readShipmentPlan, shipmentClosure, shipmentPlan, shipmentStorageKey,
} from '../lib/shipment-model.mjs';
import { productionLink } from '../lib/production';
import { shipmentRoutes } from '../lib/shipment-routes';
import type { ShipmentNode } from '../lib/shipments';

type Selection = { goals: string[]; unlocked: string[] };
type Branch = { id: string; name: string; count: number };
type State = { version: 1; draft: Selection; saved: Selection | null };
type Plan = ReturnType<typeof shipmentPlan>;
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const price = (cost: number | null) => cost === null ? 'Cost unknown' : money.format(cost);
const formatCount = (count: number, noun: string) => count + ' ' + noun + (count === 1 ? '' : 's');
const example: Selection = {
  goals: ['cargo_open_workbench_upgrade_additional_slot_2', 'cargo_production_workbench_upgrade_engine_1'],
  unlocked: ['meth_lab_1'],
};

function ResearchIcon({ name }: { name: string }) {
  return <svg className="shipment-icon" viewBox="0 0 24 24" aria-hidden="true"><use href={'#research-icon-' + name} /></svg>;
}

function BranchIcon({ id }: { id: string }) {
  return <span aria-hidden="true" className="shipment-branch-icon" style={{ maskImage: 'url(/research-art/' + id + '.png)' }} />;
}

function ItemArt({ node }: { node: ShipmentNode }) {
  return node.art
    ? <img className="shipment-art" src={node.art} alt="" width={76} height={56} loading="lazy" decoding="async" />
    : null;
}

interface NodeProps {
  node: ShipmentNode;
  selected: boolean;
  goal: boolean;
  unlocked: boolean;
  required: boolean;
  onSelect: (id: string) => void;
}

function NodeButton({ node, selected, goal, unlocked, required, onSelect, parents }: NodeProps & { parents?: string[] }) {
  return <button type="button" className={'shipment-node' + (parents ? ' shipment-node-row' : '')}
    data-node={node.id} data-goal={goal} data-unlocked={unlocked} data-required={required} aria-pressed={selected}
    onClick={() => onSelect(node.id)}>
    <ItemArt node={node} />
    <span className="shipment-node-main">
      <strong>{node.name}</strong>
      <span className={unlocked ? 'shipment-unlocked' : 'shipment-money'}>{unlocked ? <><span aria-hidden="true">✓ </span>Unlocked</> : price(node.cost)}</span>
      {parents?.length ? <small>Requires <b>{parents.join(', ')}</b></small> : null}
    </span>
    {goal && <span className="shipment-node-label">Goal</span>}
    {selected && !parents && <span className="shipment-node-label shipment-node-selected" aria-hidden="true">Selected</span>}
  </button>;
}

function ResearchGraph({ nodes, selected, goals, unlocked, required, path, focused, onSelect }: {
  nodes: ShipmentNode[]; selected: string; goals: Set<string>; unlocked: Set<string>; required: Set<string>;
  path: Set<string>; focused: boolean; onSelect: (id: string) => void;
}) {
  const graph = useMemo(() => layoutShipmentGraph(nodes), [nodes]);
  const container = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const [manualZoom, setZoom] = useState<number | null>(null);
  const [fitZoom, setFitZoom] = useState(1);
  const [dragging, setDragging] = useState(false);
  const zoom = manualZoom ?? (focused ? fitZoom : 1);
  const width = Math.ceil(graph.width * zoom);
  const height = Math.ceil(graph.height * zoom);

  function fit(area: HTMLDivElement) {
    return Math.min((area.clientWidth - 4) / graph.width, (area.clientHeight - 4) / graph.height, 1.15);
  }

  useEffect(() => {
    const area = container.current;
    if (!area) return;
    const update = () => { if (area.clientWidth && area.clientHeight) setFitZoom(fit(area)); };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(area);
    return () => observer.disconnect();
  }, [graph]);

  useEffect(() => {
    const surface = canvas.current;
    const context = surface?.getContext('2d');
    if (!surface || !context) return;
    context.clearRect(0, 0, width, height);
    context.save();
    context.scale(zoom, zoom);
    for (const node of nodes) {
      const target = graph.positions.get(node.id)!;
      for (const parent of node.prerequisites) {
        const origin = graph.positions.get(parent);
        if (!origin) continue;
        const active = path.has(parent) && path.has(node.id);
        const inPlan = required.has(parent) && required.has(node.id);
        const x1 = origin.x + graphNodeWidth / 2;
        const x2 = target.x + graphNodeWidth / 2;
        const y1 = origin.y + graphNodeHeight;
        const y2 = target.y - 3;
        const mid = (y1 + y2) / 2;
        context.strokeStyle = context.fillStyle = active ? '#2ee6c8' : inPlan ? '#e0e8eb' : '#57636b';
        context.lineWidth = active ? 3.5 : 2;
        context.beginPath();
        context.moveTo(x1, y1);
        context.lineTo(x1, mid);
        context.lineTo(x2, mid);
        context.lineTo(x2, y2);
        context.stroke();
        context.beginPath();
        context.moveTo(x2 - 5, y2 - 8);
        context.lineTo(x2 + 5, y2 - 8);
        context.lineTo(x2, y2 + 2);
        context.closePath();
        context.fill();
      }
    }
    context.restore();
  }, [graph, height, nodes, path, required, width, zoom]);

  useEffect(() => {
    const area = container.current;
    const target = graph.positions.get(selected);
    if (!area) return;
    if (!target) {
      area.scrollTo(0, 0);
      return;
    }
    const margin = Math.max(0, (area.clientWidth - width) / 2);
    area.scrollTo({
      left: Math.max(0, margin + (target.x + graphNodeWidth / 2) * zoom - area.clientWidth / 2),
      top: height <= area.clientHeight ? 0 : Math.max(0, (target.y + graphNodeHeight / 2) * zoom - area.clientHeight / 2),
    });
  }, [graph, selected, width, height, zoom]);

  function startDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'touch' || event.button !== 0 || (event.target as HTMLElement).closest('button')) return;
    const area = event.currentTarget;
    drag.current = { x: event.clientX, y: event.clientY, left: area.scrollLeft, top: area.scrollTop };
    area.setPointerCapture(event.pointerId);
    setDragging(true);
  }
  function moveDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (drag.current) event.currentTarget.scrollTo(
      drag.current.left + drag.current.x - event.clientX,
      drag.current.top + drag.current.y - event.clientY,
    );
  }
  function stopDrag() {
    drag.current = null;
    setDragging(false);
  }
  return <div className="shipment-graph">
    <div className="shipment-zoom" role="group" aria-label="Research tree zoom">
      <button type="button" aria-label="Zoom in" disabled={zoom >= 1.5} onClick={() => setZoom(Math.min(1.5, zoom + 0.15))}>+</button>
      <button type="button" aria-label="Zoom out" disabled={zoom <= 0.08} onClick={() => setZoom(Math.max(0.08, zoom - 0.15))}>−</button>
      <button type="button" aria-label="Fit tree to canvas" onClick={() => setZoom(focused ? null : fitZoom)}><ResearchIcon name="expand" /></button>
    </div>
    <div className="shipment-viewport" data-dragging={dragging} tabIndex={0} role="region" aria-label="Research tree canvas"
      ref={container} onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={stopDrag}
      onPointerCancel={stopDrag} onLostPointerCapture={stopDrag}>
      <div className="shipment-stage" style={{ width, height }}>
        <canvas aria-hidden="true" ref={canvas} width={width} height={height} />
        <div className="shipment-diagram" style={{ transform: 'scale(' + zoom + ')' }}>
          {nodes.map(node => {
            const position = graph.positions.get(node.id)!;
            return <div key={node.id} className="shipment-tile" style={{ left: position.x, top: position.y, width: graphNodeWidth, height: graphNodeHeight }}>
              <NodeButton node={node} selected={node.id === selected} goal={goals.has(node.id)} unlocked={unlocked.has(node.id)}
                required={required.has(node.id)} onSelect={onSelect} />
            </div>;
          })}
        </div>
      </div>
    </div>
  </div>;
}

interface PlanProps {
  plan: Plan;
  goals: ShipmentNode[];
  feedback: string;
  hasSaved: boolean;
  canSave: boolean;
  isExample: boolean;
  reference: string | null;
  clipboardFallback: string;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
  onMark: (id: string) => void;
  onExample: () => void;
  onStart: () => void;
  onSave: () => void;
  onRestore: () => void;
  onCopy: () => void;
  close?: () => void;
}

function PlanPanel({ plan, goals, feedback, hasSaved, canSave, isExample, reference, clipboardFallback, onSelect, onRemove, onMark, onExample, onStart, onSave, onRestore, onCopy, close }: PlanProps) {
  return <>
    <div className="shipment-plan-head">
      <h2 className="shipment-heading" id={close ? 'shipment-mobile-title' : undefined}>My plan</h2>
      {close && <button type="button" className="shipment-control" aria-label="Close plan" onClick={close}><span aria-hidden="true">×</span></button>}
    </div>
    {isExample && <div className="shipment-example-label"><span>Example plan</span><button type="button" className="shipment-text-button" onClick={onStart}>Start my plan</button></div>}
    <div className="shipment-total" aria-live="polite">
      <strong>{money.format(plan.knownCost)}</strong>
      <span>{plan.unknownCost ? 'Known research subtotal' : 'Remaining research'}</span>
      <small>{formatCount(goals.length, 'goal')} · {plan.pending.length} to unlock</small>
    </div>
    {goals.length ? <>
      <div className="shipment-plan-section">
        <h3>Goals</h3>
        <ul className="shipment-goals">
          {goals.map(node => <li key={node.id}>
            <button className="shipment-plan-link" type="button" onClick={() => onSelect(node.id)}>{node.name}</button>
            <button className="shipment-remove" type="button" aria-label={'Remove ' + node.name + ' from plan'} onClick={() => onRemove(node.id)}><span aria-hidden="true">×</span></button>
          </li>)}
        </ul>
      </div>
      <div className="shipment-plan-section">
        <h3>Unlock order</h3>
        {plan.pending.length ? <ol className="shipment-order">{(plan.pending as ShipmentNode[]).map((node, index) => <li key={node.id}>
          <ItemArt node={node} /><span className="shipment-order-number" aria-hidden="true">{index + 1}</span>
          <button className="shipment-plan-link" type="button" onClick={() => onSelect(node.id)}>{node.name}</button>
          <strong className="shipment-money">{price(node.cost)}</strong>
        </li>)}</ol> : <p className="shipment-muted">All required shipments are marked unlocked.</p>}
        {plan.unknownCost > 0 && <p className="shipment-muted">{formatCount(plan.unknownCost, 'cost')} missing from the subtotal.</p>}
        {(plan.tier > 0 || plan.years > 0) && <p className="shipment-gates">
          {plan.tier > 0 && <span>District tier {plan.tier}</span>}
          {plan.years > 0 && <span>{plan.years.toLocaleString('en-US')} jail years</span>}
        </p>}
        {plan.done.length > 0 && <details className="shipment-done">
          <summary>{plan.done.length === 1 ? plan.done[0].name + ' already unlocked.' : plan.done.length + ' already unlocked'}</summary>
          <ul>{(plan.done as ShipmentNode[]).map(node => <li key={node.id}>
            <span>{node.name}</span>
            <button className="shipment-remove" type="button" aria-label={'Undo unlocked mark for ' + node.name} onClick={() => onMark(node.id)}>Undo</button>
          </li>)}</ul>
        </details>}
      </div>
    </> : <div className="shipment-plan-empty">
      <p>Choose an unlock and add it as a goal. The plan will show what you need to research first.</p>
      <button type="button" className="shipment-control" onClick={onExample}>Try a production example</button>
    </div>}
    <div className="shipment-plan-actions">
      <button type="button" className="btn" aria-label={isExample ? 'Save example as my plan' : undefined} disabled={!canSave} onClick={onSave}>Save plan</button>
      <button type="button" className="shipment-text-button" disabled={!goals.length} onClick={onCopy}>Copy summary</button>
      {hasSaved && <button type="button" className="shipment-text-button" onClick={onRestore}>Restore saved plan</button>}
      {reference && <a href={reference} className="shipment-plan-reference"><ResearchIcon name="external" /> View selected item</a>}
    </div>
    {clipboardFallback && <label className="shipment-clipboard">Copy this summary <textarea readOnly value={clipboardFallback} onFocus={event => event.currentTarget.select()} /></label>}
    <p className="shipment-muted shipment-feedback" role="status">{feedback || (isExample ? 'Save the example to keep it in this browser.' : 'Plans are saved in this browser.')}</p>
  </>;
}

export default function ShipmentPlanner({ nodes, branches }: { nodes: ShipmentNode[]; branches: Branch[] }) {
  const model = useMemo(() => createShipmentModel(nodes), [nodes]);
  const [state, setState] = useState<State>({ version: 1, draft: example, saved: null });
  const [isExample, setIsExample] = useState(true);
  const [guideRoute, setGuideRoute] = useState('');
  const [branch, setBranch] = useState(branches.find(item => item.id === 'production')?.name ?? branches[0].name);
  const [view, setView] = useState<'tree' | 'list' | null>(null);
  const [mobile, setMobile] = useState(false);
  const [selected, setSelected] = useState(example.goals[0]);
  const [activeMobileNode, setActiveMobileNode] = useState('');
  const [query, setQuery] = useState('');
  const [onlyPlan, setOnlyPlan] = useState(true);
  const [feedback, setFeedback] = useState('');
  const [clipboardFallback, setClipboardFallback] = useState('');
  const [pictureError, setPictureError] = useState(false);
  const canWrite = useRef(true);
  const modal = useRef<HTMLDialogElement>(null);
  const workspace = useRef<HTMLDivElement>(null);
  const detail = useRef<HTMLElement>(null);
  const reveal = useRef(false);
  const draft = state.draft;
  const plan = useMemo(() => shipmentPlan(draft, model), [draft, model]);
  const goals = useMemo(() => new Set(draft.goals), [draft.goals]);
  const unlocked = useMemo(() => new Set(draft.unlocked), [draft.unlocked]);
  const selectedNode = model.byId.get(selected) as ShipmentNode | undefined;
  const path = useMemo(() => shipmentClosure([selected], model), [selected, model]);
  const branchNodes = useMemo(() => model.ordered.filter((node: ShipmentNode) => node.branch === branch) as ShipmentNode[], [branch, model]);
  const hasBranchPath = branchNodes.some(node => plan.required.has(node.id));
  const focused = onlyPlan && hasBranchPath;
  const visibleNodes = useMemo(() => focused ? branchNodes.filter(node => plan.required.has(node.id)) : branchNodes, [branchNodes, focused, plan.required]);
  const trimmed = query.trim().toLowerCase();
  const results = trimmed ? nodes.filter(node => trimmed.split(/\s+/).every(term => (node.name + ' ' + node.id + ' ' + node.branch).toLowerCase().includes(term))) : [];

  useEffect(() => {
    try {
      const raw = localStorage.getItem(shipmentStorageKey);
      if (raw === null) return;
      const savedState = readShipmentPlan(raw, model) as State;
      setIsExample(false);
      setState(savedState);
      const node = model.byId.get(savedState.draft.goals[0]);
      setSelected(node?.id ?? '');
      if (node) setBranch(node.branch);
      setOnlyPlan(Boolean(node));
    }
    catch {
      canWrite.current = false;
      setFeedback('Saved research could not be read. You can still use this planner for this visit.');
    }
  }, [model]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const route = shipmentRoutes.find(item => item.slug === params.get('route'));
    if (route && route.goals.every(id => model.byId.has(id))) {
      // Preview in memory. Never write to storage on navigation, or mix in demo goals.
      setState(current => {
        const draft = current.draft === example ? emptyShipmentSelection() : current.draft;
        return {...current, draft:{...draft, goals:[...new Set([...draft.goals, ...route.goals])]}};
      });
      setIsExample(false);
      setGuideRoute(route.name);
      const target = model.byId.get(route.goals[route.goals.length - 1]);
      setBranch(target.branch);
      setSelected(target.id);
      setActiveMobileNode(target.id);
      setOnlyPlan(true);
      return;
    }
    const requested = params.get('unlock');
    const target = requested && model.byId.get(requested);
    if (target) {
      // A linked item should not inherit the sample production costs.
      setState(current => current.draft === example ? {...current, draft:emptyShipmentSelection()} : current);
      setIsExample(false);
      setBranch(target.branch);
      setSelected(target.id);
      setActiveMobileNode(target.id);
      setOnlyPlan(false);
    }
  }, [model]);

  useEffect(() => {
    const breakpoint = matchMedia('(max-width: 800px)');
    const apply = () => {
      setMobile(breakpoint.matches);
      if (!breakpoint.matches && modal.current?.open) modal.current.close();
    };
    apply();
    breakpoint.addEventListener('change', apply);
    return () => breakpoint.removeEventListener('change', apply);
  }, []);

  const effectiveView = view ?? (mobile ? 'list' : 'tree');
  useEffect(() => {
    if (!reveal.current) return;
    reveal.current = false;
    const viewClass = effectiveView === 'list' ? '.shipment-list-view' : '.shipment-tree-view';
    const row = workspace.current?.querySelector<HTMLElement>(viewClass + ' [aria-pressed="true"]');
    row?.scrollIntoView({ block: 'nearest' });
    row?.focus({ preventScroll: true });
  }, [selected, branch, effectiveView]);

  function store(next: State, label = '', persist = !isExample) {
    if (guideRoute) {
      setGuideRoute('');
      const url = new URL(location.href);
      url.searchParams.delete('route');
      history.replaceState(history.state, '', url);
    }
    setState(next);
    setClipboardFallback('');
    if (!persist) { setFeedback(label); return; }
    setIsExample(false);
    if (!canWrite.current) return;
    try {
      localStorage.setItem(shipmentStorageKey, JSON.stringify(next));
      setFeedback(label);
    } catch {
      canWrite.current = false;
      setFeedback('Browser storage is unavailable. Your current plan is still open.');
    }
  }

  function select(id: string, focus = false) {
    const node = model.byId.get(id) as ShipmentNode | undefined;
    if (!node) return;
    if (focus) reveal.current = true;
    setBranch(node.branch);
    setSelected(id);
    if (mobile) setActiveMobileNode(id);
    setPictureError(false);
    if (!plan.required.has(id)) setOnlyPlan(false);
    setQuery('');
  }
  function chooseBranch(next: string) {
    setBranch(next);
    setSelected('');
    setOnlyPlan(false);
    setQuery('');
  }
  function startPlan() {
    setOnlyPlan(false);
    setQuery('');
    store({ version: 1, draft: emptyShipmentSelection(), saved: state.saved }, 'Your plan is ready. Choose an unlock to begin.', true);
    modal.current?.close();
  }
  function toggleGoal(id: string) {
    const next = goals.has(id) ? draft.goals.filter(goal => goal !== id) : [...draft.goals, id];
    store({ ...state, draft: { ...draft, goals: next } });
  }
  function mark(id: string) {
    const next = unlocked.has(id) ? draft.unlocked.filter(value => value !== id) : [...draft.unlocked, id];
    store({ ...state, draft: { ...draft, unlocked: next } });
  }
  function useExample() {
    const chosen = example.goals.filter(id => model.byId.has(id));
    if (!chosen.length) return;
    const next = {
      goals: [...new Set([...draft.goals, ...chosen])],
      unlocked: [...new Set([...draft.unlocked, ...example.unlocked.filter(id => model.byId.has(id))])],
    };
    select(chosen[0]);
    setOnlyPlan(true);
    store({ ...state, draft: next }, 'Production example added to the current plan.');
    modal.current?.close();
  }
  async function copySummary() {
    const heading = 'ROB RUN Shipments — ' + (plan.unknownCost ? 'known research subtotal ' : 'remaining research ') + money.format(plan.knownCost);
    const ordered = (plan.pending as ShipmentNode[]).map((node, index) => (index + 1) + '. ' + node.name + ' · ' + price(node.cost));
    const summary = [
      heading, 'Goals: ' + draft.goals.map(id => model.byId.get(id).name).join(', '),
      ...ordered, ...(plan.tier ? ['District tier: ' + plan.tier] : []), ...(plan.years ? ['Jail years: ' + plan.years] : []),
      'Research fees only.', 'https://robrun.win/research/',
    ].join('\n');
    try { await navigator.clipboard.writeText(summary); setFeedback('Plan summary copied.'); setClipboardFallback(''); }
    catch { setClipboardFallback(summary); setFeedback('Copy the plan from the text field.'); }
  }

  const planProps: PlanProps = {
    plan, goals: draft.goals.map(id => model.byId.get(id)), feedback, hasSaved: state.saved !== null, isExample,
    reference: selectedNode?.href ?? null,
    canSave: draft.goals.length > 0 || draft.unlocked.length > 0, clipboardFallback,
    onSelect: id => { if (modal.current?.open) modal.current.close(); select(id, true); },
    onRemove: toggleGoal, onMark: mark, onExample: useExample, onStart: startPlan,
    onSave: () => store({ ...state, saved: draft }, 'Plan saved in this browser.', true),
    onRestore: () => {
      if (!state.saved) return;
      store({ ...state, draft: state.saved }, 'Saved plan restored.');
      const firstGoal = state.saved.goals[0];
      if (firstGoal) select(firstGoal);
      setOnlyPlan(Boolean(firstGoal));
    },
    onCopy: copySummary,
  };
  const itemActions = selectedNode && <>
    <button type="button" className={goals.has(selected) ? 'shipment-control shipment-outline-action' : 'btn'} onClick={() => toggleGoal(selected)}>{goals.has(selected) ? 'Remove goal' : 'Add to plan'}</button>
    <button type="button" className="shipment-control shipment-fill-action" onClick={() => mark(selected)}>{unlocked.has(selected) ? 'Unmark unlocked' : 'Mark unlocked'}</button>
  </>;
  const quickActions = selectedNode && <div className="shipment-quick-actions">
    {itemActions}<button type="button" className="shipment-text-button" onClick={() => {
      detail.current?.scrollIntoView({ block: 'start' });
      detail.current?.focus({ preventScroll: true });
    }}>Details ↓</button>
  </div>;
  const activeBranch = branches.find(item => item.name === branch);

  return <>
    {guideRoute && <div className="shipment-guide-route" role="status">
      <strong>{guideRoute}</strong> · Preview with your current goals. Edits update your draft. Choose Save plan to replace your saved plan.
      {' '}<a href="/research/">Exit preview</a>
    </div>}
    <div id="research-workspace" className="shipment-workspace" ref={workspace}>
      <aside className="shipment-navigation" aria-label="Find shipments">
        <h2 className="shipment-heading">Find an unlock</h2>
        <label className="sr-only" htmlFor="shipment-search">Search shipment nodes</label>
        <div className="shipment-search-field">
          <ResearchIcon name="search" />
          <input id="shipment-search" type="search" placeholder="Search an unlock" value={query} onChange={event => setQuery(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Escape') setQuery('');
              if (event.key === 'Enter' && results.length) select(results[0].id, true);
            }} />
        </div>
        {trimmed && <div className="shipment-results" aria-label="Matching shipments">
          {results.length ? results.slice(0, 8).map(node => <button type="button" key={node.id} onClick={() => select(node.id, true)}>
            <strong>{node.name}</strong><span>{node.branch} · {price(node.cost)}</span>
          </button>) : <p role="status">No matching unlocks. Try a shorter name.</p>}
          {results.length > 8 && <p>Showing 8 of {results.length}. Refine your search for more.</p>}
        </div>}
        <div className="shipment-branches" role="group" aria-label="Shipment branches">
          {branches.map(item => <button type="button" key={item.id} aria-pressed={item.name === branch} onClick={() => chooseBranch(item.name)}>
            <BranchIcon id={item.id} /><span>{item.name}</span><small>{item.count}</small>
          </button>)}
        </div>
      </aside>
      <section className="shipment-center" aria-label="Shipment research browser" data-view={view ?? 'auto'}>
        <div className="shipment-center-head">
          <h2 className="shipment-heading">{branch}</h2>
          <label className="shipment-mobile-branch"><span className="sr-only">Branch</span><BranchIcon id={activeBranch?.id ?? 'production'} />
            <select value={branch} onChange={event => chooseBranch(event.target.value)}>
              {branches.map(item => <option key={item.id}>{item.name}</option>)}
            </select>
          </label>
          <div className="shipment-switch" role="group" aria-label="Shipment presentation">
            <button type="button" data-ship-view="tree" aria-pressed={effectiveView === 'tree'} onClick={() => setView('tree')}><ResearchIcon name="tree" />Tree</button>
            <button type="button" data-ship-view="list" aria-pressed={effectiveView === 'list'} onClick={() => setView('list')}><ResearchIcon name="list" />List</button>
          </div>
        </div>
        <div className="shipment-tree-view" data-focused={focused}>
          <ResearchGraph key={branch + focused} nodes={visibleNodes} selected={selected} goals={goals} unlocked={unlocked} required={plan.required} path={path} focused={focused} onSelect={select} />
        </div>
        <ol className="shipment-list-view" data-focused={focused}>
          {visibleNodes.map((node, index) => {
            const followsPrevious = focused && index > 0 && node.prerequisites.includes(visibleNodes[index - 1].id);
            return <li key={node.id}>
              {followsPrevious && <div className="shipment-list-connector" aria-hidden="true"><ResearchIcon name="arrow" /></div>}
              {focused && index > 0 && !followsPrevious && <div className="shipment-list-divider">Another path</div>}
              <NodeButton node={node} selected={node.id === selected} goal={goals.has(node.id)} unlocked={unlocked.has(node.id)} required={plan.required.has(node.id)}
                onSelect={select} parents={node.prerequisites.map(id => model.byId.get(id).name)} />
              {mobile && activeMobileNode === node.id && selected === node.id && quickActions}
            </li>;
          })}
        </ol>
        <div className="shipment-view-footer">
          <p className="shipment-graph-key"><span>Selected path</span><span>In plan</span><span>Other prerequisite</span></p>
          {hasBranchPath && <button type="button" className="shipment-text-button" onClick={() => setOnlyPlan(!focused)}>{focused ? 'Show full branch' : 'Show plan paths'}</button>}
          {selectedNode && <a href="#selected-unlock">Selected unlock ↓</a>}
        </div>
        {mobile && effectiveView === 'tree' && activeMobileNode === selected && quickActions}
      </section>
      <aside className="shipment-desktop-plan" aria-label="Research plan"><PlanPanel {...planProps} /></aside>
    </div>
    <section className="shipment-detail" id="selected-unlock" tabIndex={-1} ref={detail} aria-labelledby="selected-unlock-heading">
      <h2 className="shipment-heading" id="selected-unlock-heading">Selected unlock</h2>
      {selectedNode ? <div className="shipment-detail-content">
        {selectedNode.art && !pictureError && <img src={selectedNode.art} alt="" width={180} height={142} loading="lazy" onError={() => setPictureError(true)} />}
        <div>
          <h3>{selectedNode.name}</h3>
          <dl>
            <div><dt>Research fee</dt><dd className="shipment-money">{price(selectedNode.cost)}</dd></div>
            <div><dt>Requires</dt><dd>{selectedNode.prerequisites.length ? selectedNode.prerequisites.map(id => model.byId.get(id).name).join(', ') : 'Starting unlock'}</dd></div>
            {selectedNode.tier > 0 && <div><dt>District tier</dt><dd>{selectedNode.tier}</dd></div>}
            {selectedNode.years > 0 && <div><dt>Jail years</dt><dd>{selectedNode.years.toLocaleString('en-US')}</dd></div>}
          </dl>
          <div className="shipment-detail-actions">{itemActions}{productionLink(selected) && <a href={productionLink(selected,true,!isExample&&unlocked.has(selected))}>Plan production →</a>}{selectedNode.href && <a href={selectedNode.href}><ResearchIcon name="external" /> View item reference</a>}</div>
        </div>
      </div> : <p className="shipment-muted">Select an item in the tree or list to see what it needs, mark it unlocked, or add it to your plan.</p>}
    </section>
    <aside className="shipment-mobile-bar" aria-label="Open research plan">
      <div><strong>{money.format(plan.knownCost)}</strong><small>{plan.unknownCost ? 'Known subtotal · ' : ''}{formatCount(draft.goals.length, 'goal')} · {plan.pending.length} to unlock</small></div>
      <button type="button" className="btn" onClick={() => modal.current?.showModal()}>My plan</button>
    </aside>
    <dialog className="shipment-mobile-dialog" aria-labelledby="shipment-mobile-title" ref={modal}>
      <div className="shipment-sheet"><PlanPanel {...planProps} close={() => modal.current?.close()} /></div>
    </dialog>
  </>;
}
