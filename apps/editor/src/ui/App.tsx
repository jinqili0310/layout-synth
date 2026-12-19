/**
 * The builder: pages and the page outline on the left, the page itself in the middle (edited in place), the
 * block palette and the selected block's settings on the right. The solver decides every position and size.
 */
import { logoCss } from '../model/logo';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { newId } from '../ids';
import { heuristicFromKey, heuristicKey, type DocBlock, type EditorDoc } from '../model/doc';
import { dropContextOf, dropSubjectOf } from '../model/dropContext';
import type { Placement } from '../model/geometry';
import { PAGE_PADDING } from '../export/types';
import { setComposition, setDensity, setHeuristic, setTheme } from '../model/edits';
import { insertionHint, insertionIndex, type Insertion } from '../model/insertion';
import type { AddKind } from '../model/labels';
import { derivePage } from '../model/page';
import { geometryReadout } from '../model/readout';
import { randomDoc, sampleDoc, websiteDoc } from '../model/samples';
import { isSiteId, sharedBlocks, type Site } from '../model/site';
import { LIMITS } from '../model/limits';
import { sectionName } from '../model/sections';
import { AddTab } from './AddTab';
import { AllPages } from './AllPages';
import { BlockTab } from './BlockTab';
import { useButtonLinks } from './useButtonLinks';
import { useDeletePage } from './pageDelete';
import { browserStorage } from './browserStorage';
import { seedStarter } from '../model/starter';
import { landingPlan, type LandingPlan } from '../model/landing';
import { emptyStoreDoc } from '../model/homePage';
import { Canvas } from './Canvas';
import { FirstSteps } from './FirstSteps';
import { canvasLayers } from './CanvasLayers';
import { HintBar } from './HintBar';
import { LandingNotice } from './LandingNotice';
import { Preview } from './Preview';
import { RightPanel, type PanelTab } from './RightPanel';
import { StyleTab } from './StyleTab';
import { themeCss } from '../theme/css';
import { packById } from '../theme/packs';
import { SectionBar } from './SectionBar';
import { TryAnotherPicker, useTryAnother } from './TryAnother';
import { sectionLayer } from './SectionChrome';
import { SitePanel } from './SitePanel';
import { SideResizer } from './SideResizer';
import { useSideWidths } from './sideWidths';
import { Sidebar } from './Sidebar';
import { Toolbar } from './Toolbar';
import { ToolsMenu } from './ToolsMenu';
import { TopBar } from './TopBar';
import { useCanvasView } from './useCanvasView';
import { useDocuments, type Documents } from './useDocuments';
import type { DropActions } from './useCanvasDrop';
import { useEditing, type Editing } from './useEditing';
import { useExport } from './useExport';
import { useFirstSteps } from './useFirstSteps';
import { useGaps, type Gaps } from './useGaps';
import { useFormTry } from './useFormTry';
import { useLayout } from './useLayout';
import { useLiveWatches } from './liveWatch';
import { useLiveDrag } from './useLiveDrag';
import { useSectionSelect, type SectionSelect } from './useSectionSelect';
import { useSections } from './useSections';
import { useShortcuts } from './useShortcuts';
import { useSite, useSiteStore, type SiteState } from './useSite';
import { useVerify } from './useVerify';
import { useView } from './useView';
import { useDevMode } from './useDevMode';

const storage = browserStorage();
seedStarter(storage, window.location.search);
let landing: LandingPlan | undefined = landingPlan(storage, window.location.search);
const TYPED_KINDS: ReadonlySet<AddKind> = new Set<AddKind>(['text', 'h1', 'h2', 'h3']);

interface Panels {
  left: boolean;
  right: boolean;
  tab: PanelTab;
  focusSearch: number;
  reveal: { id: string; n: number } | undefined;
}

function usePanels() {
  const [panels, setPanels] = useState<Panels>({ left: true, right: true, tab: 'add', focusSearch: 0, reveal: undefined });
  return {
    panels,
    setLeft: (left: boolean) => setPanels((p) => ({ ...p, left })),
    setRight: (right: boolean) => setPanels((p) => ({ ...p, right })),
    showTab: (tab: PanelTab, focusSearch = false) => setPanels((p) => ({ ...p, right: true, tab, focusSearch: focusSearch ? p.focusSearch + 1 : p.focusSearch })),
    reveal: (id: string) => setPanels((p) => ({ ...p, reveal: { id, n: (p.reveal?.n ?? 0) + 1 } })),
  };
}

type PanelControls = ReturnType<typeof usePanels>;

function useBuilderShortcuts(docs: Documents, editing: Editing, gaps: Gaps, section: SectionSelect) {
  const { editingId, edits, select } = editing;
  // The site's top and footer stay where they are on every page: no delete or move from the keyboard.
  const selectedId = editing.selectedId !== undefined && !isSiteId(editing.selectedId) ? editing.selectedId : undefined;
  const keys = useMemo(() => ({
    undo: docs.undo,
    redo: docs.redo,
    deleteSelected: () => selectedId && !editingId && edits.remove(selectedId),
    // With a gap selected, Alt+Up makes its role one step larger and Alt+Down one step smaller.
    moveSelected: (delta: number) => (gaps.selected ? gaps.step(-delta) : selectedId && !editingId && edits.move(selectedId, delta)),
    escape: () => {
      select(undefined);
      gaps.clear();
      section.clear();
    },
  }), [docs.undo, docs.redo, selectedId, editingId, edits, select, gaps, section]);
  useShortcuts(keys);
}

/** "/" in an empty block: the block goes away and the palette opens where it was. */
function slashHandler(site: SiteState, editing: Editing, ui: PanelControls) {
  return (id: string): void => {
    const i = site.doc.blocks.findIndex((b) => b.id === id);
    const prev = site.doc.blocks[i - 1];
    const next = site.doc.blocks[i + 1];
    editing.edits.remove(id);
    const at: Insertion | undefined = prev ? { id: prev.id, where: 'after' } : next ? { id: next.id, where: 'before' } : undefined;
    editing.setInsertion(at);
    ui.showTab('add', true);
  };
}

/** Moves an older landing site to the current one once, as one undo step (model/landing.ts); returns its notice. */
function useLanding(docs: Documents<Site>): { notice: string | undefined; close(): void } {
  const [notice, setNotice] = useState<string | undefined>();
  useEffect(() => {
    const plan = landing;
    landing = undefined;
    if (plan) docs.replacePages(plan);
    if (plan?.notice) setNotice(plan.notice);
  }, [docs]);
  return { notice, close: useCallback(() => setNotice(undefined), []) };
}

export function App() {
  const siteStore = useSiteStore(storage);
  const docs = useDocuments(storage, siteStore.aux, () => emptyStoreDoc(window.location.search));
  const landed = useLanding(docs);
  const site = useSite(siteStore, docs);
  const { doc, change } = site;
  const [allPages, setAllPages] = useState(false);
  const derived = useMemo(() => derivePage(doc), [doc]);
  const links = useButtonLinks(doc, derived, site.pages);
  const deletePage = useDeletePage({ open: docs.doc, pages: site.pages, load: useCallback((id: string) => docs.store.load(id), [docs.store]), remove: docs.remove });
  const pack = packById(doc.theme);
  const tried = useFormTry(derived.drawn);
  const live = useLayout(tried.page);
  const steps = useFirstSteps(storage);
  const editing = useEditing(doc, change, steps.tick);
  const view = useView();
  const dev = useDevMode(storage);
  const cv = useCanvasView(view, live);
  const liveDrag = useLiveDrag(doc, cv.placement?.w ?? view.width, live);
  const watches = useLiveWatches(liveDrag);
  const ui = usePanels();
  const { verify, runVerify } = useVerify(live, tried.page);
  const exporter = useExport(doc, derived, live, { site: site.site, pages: site.pages, load: useCallback((id: string) => docs.store.load(id), [docs.store]) });
  const gaps = useGaps(doc, change, watches.spacing, {
    blockSelected: editing.selectedId !== undefined,
    onSelect: useCallback(() => {
      editing.select(undefined);
      ui.showTab('style');
    }, [editing.select, ui.showTab]),
  });
  const section = useSectionSelect({ doc, editing, gapSelected: gaps.selected !== undefined, clearGap: gaps.clear, showAdd: useCallback(() => ui.showTab('add'), [ui.showTab]), reveal: ui.reveal });
  const tryAnother = useTryAnother({ doc, change, placement: cv.placement, blocks: cv.blocks, selectedSection: section.key ?? editing.selectedId, onStep: steps.tick });
  const sections = useSections({ doc, derived, change, placement: tryAnother.placement, scale: cv.scale, selectedId: editing.selectedId, selectedSection: section.key });
  const sectionChrome = sectionLayer({
    width: cv.placement?.w, scale: cv.scale, spans: sections.spans, groups: section.groups, selected: section.key, name: section.key === undefined ? '' : sectionName(section.key, doc.blocks), onAdd: section.addTo, onOpen: section.open,
  });
  useBuilderShortcuts(docs, editing, gaps, section);
  const select = useCallback((id: string | undefined) => {
    editing.select(id);
    if (id) ui.reveal(id);
  }, [editing, ui]);
  const layers = canvasLayers({
    placement: cv.placement, scale: cv.scale, doc, editing,
    onSettings: () => ui.showTab('block'),
    onPlus: (at) => { editing.setInsertion(at); ui.showTab('add'); },
    onSlash: slashHandler(site, editing, ui), site, liveResize: watches.resize,
  }, liveDrag.view?.byId ?? cv.byId);
  const selected = doc.blocks.find((b) => b.id === editing.selectedId);
  const barSpan = sections.spans.find((s) => s.key === sections.key);
  const addBlock = (kind: AddKind, slot?: number, picture?: string, made?: DocBlock): void => {
    editing.edits.add(kind, slot, picture, made);
    if (!TYPED_KINDS.has(kind) && kind !== 'divider') ui.showTab('block');
  };
  const { panels } = ui;
  const widths = useSideWidths({ left: panels.left, right: panels.right });
  const { drop, dropContext, subjectOf } = useDrops(doc, editing, cv.placement, addBlock);
  const sitePanel = <SitePanel site={site.site} pages={site.pages} pack={pack} onSite={site.updateSite} />;

  return (
    <div className={['app', panels.left ? '' : 'no-left', panels.right ? '' : 'no-right'].join(' ')} style={widths.style}>
      <style data-testid="theme-css">{themeCss(pack)}</style>
      <style data-testid="logo-css">{logoCss(site.site.logo?.image)}</style>
      <TopBar title={doc.title} save={docs.save} leftPanel={panels.left} onLeftPanel={ui.setLeft} onRename={(title) => change((d) => ({ ...d, title }), 'title')}>
        <ToolsMenu
          title={doc.title} dev={dev.on} deviceId={view.deviceId} outlines={view.outlines} verify={verify}
          onSample={() => docs.create({ ...sampleDoc(newId('p')) })}
          onWebsite={() => docs.create(websiteDoc(newId('p')))}
          onRandom={(n, seed) => docs.create(randomDoc(newId('p'), { seed, blocks: Math.min(n, LIMITS.maxBlocks - sharedBlocks(site.site)) }))}
          onDevice={(id) => { view.setFit(false); view.setDevice(id); }}
          onOutlines={view.setOutlines} onVerify={runVerify} onDelete={() => deletePage(doc.id, true)} onLeaveDev={dev.leave}
        />
      </TopBar>
      {docs.save.status === 'failed' && <div className="banner" role="alert" data-testid="save-error">{docs.save.message}</div>}
      {panels.left && (
        <Sidebar
          siteName={site.site.name} logo={site.site.logo?.image} pack={pack} onAllPages={() => setAllPages(true)}
          pages={docs.pages} currentId={doc.id} title={doc.title} onOpen={docs.open} onNew={() => docs.create()}
          outline={{
            blocks: doc.blocks, tones: doc.tones, pack, problems: links.problems, selectedId: editing.selectedId, selectedSection: section.key, currentSection: sections.key,
            onSelect: select, onSelectSection: section.select, onAddToSection: section.addTo, onMove: editing.edits.moveToSlot, live: watches.outline,
          }}
          footer={<FirstSteps state={steps.state} onClose={steps.close} />}
        />
      )}
      {panels.left && <SideResizer side="left" widths={widths} />}
      <Toolbar
        width={view.width} fit={view.fit} scale={cv.scale} zoom={view.zoom} points={cv.points}
        canUndo={docs.canUndo} canRedo={docs.canRedo} rightPanel={panels.right}
        onWidth={view.setWidth} onFit={view.setFit} onZoom={view.setZoom} onUndo={docs.undo} onRedo={docs.redo}
        onRightPanel={ui.setRight} onPreview={() => { steps.tick('preview'); exporter.openPreview(); }} onDownload={exporter.download}
      />
      <main className="workspace">
        {(editing.notice ?? exporter.error) && <div className="banner" role="alert">{editing.notice ?? exporter.error}</div>}
        <Canvas
          placement={tryAnother.placement} blocks={tryAnother.blocks} preview={tryAnother.layer.frame?.key} placeholders={derived.placeholders} captions={derived.captions} editingId={editing.editingId} scale={cv.scale} bands={sections.bands} tones={sections.tones} pack={pack}
          drawAll={view.drawAll} outlines={dev.on && view.outlines} selectedId={editing.selectedId} foldHeight={view.foldHeight} backToTop={site.site.backToTop} reveal={panels.reveal}
          empty={<EmptyPage onAdd={() => editing.edits.add('text')} />}
          pageLayer={layers.pageLayer} screenLayer={layers.screenLayer} sectionLayer={sectionChrome.layer} sectionArea={sectionChrome.area}
          sectionBar={barSpan && !exporter.previewing ? { span: barSpan, bar: <SectionBar name={sections.name} tone={sections.tone} pack={pack} canTry={sections.canTry} picking={tryAnother.picker.key !== undefined} opener={tryAnother.opener} onTone={sections.setTone} onAnother={() => tryAnother.picker.open(sections.key)} /> } : undefined}
          drop={drop} dropContext={dropContext} subjectOf={subjectOf} heuristicKey={heuristicKey(doc.heuristic)} live={liveDrag} movePreview={watches.move} addPreview={watches.add} gaps={gaps.props}
          onSelect={editing.select} onEdit={editing.edit} tips={links.tips} onBackground={() => { editing.select(undefined); gaps.clear(); section.clear(); }} onPanelWidth={cv.onPanelWidth} onView={sections.onView}
        />
        {landed.notice && <LandingNotice text={landed.notice} onUndo={docs.undo} onClose={landed.close} />}
        <HintBar live={live} placement={cv.placement} docBlocks={doc.blocks.length} laidOut={derived.page.blocks.length} />
      </main>
      {panels.right && (
        <RightPanel tab={panels.tab} onTab={(tab) => ui.showTab(tab)}>
          {panels.tab === 'add' && <AddTab hint={insertionHint(doc, insertionIndex(doc, editing.insertion, editing.selectedId), editing.insertion?.beside)} focusSearch={panels.focusSearch} pack={pack} onAdd={(kind) => addBlock(kind)} onAddPicture={(src) => addBlock('image', undefined, src)} />}
          {panels.tab === 'block' && selected && isSiteId(selected.id) && <div className="tab-body">{sitePanel}</div>}
          {panels.tab === 'block' && !(selected && isSiteId(selected.id)) && <BlockTab block={selected} problem={selected && links.problems.get(selected.id)} geometry={selected && geometryReadout(cv.placement, selected.id)} edits={editing.edits} links={links.choices} formTry={tried.form} />}
          {panels.tab === 'style' && (
            <StyleTab
              heuristicKey={heuristicKey(doc.heuristic)} steps={gaps.props.steps} selectedRole={gaps.selected?.role} refused={gaps.refused} onStep={(role, delta) => gaps.step(delta, role)} frame={cv.placement?.frame}
              onHeuristic={(key) => change((d) => setHeuristic(d, heuristicFromKey(key)))} onDensity={(density) => change((d) => setDensity(d, density))}
              composition={doc.composition ?? 'calm'} onComposition={(c) => change((d) => setComposition(d, c))}
              packId={pack.id} onPack={(id) => change((d) => setTheme(d, id))} site={sitePanel}
            />
          )}
        </RightPanel>
      )}
      {panels.right && <SideResizer side="right" widths={widths} />}
      {allPages && (
        <AllPages
          pack={pack}
          site={site.site} pages={site.pages} summaries={docs.pages} currentId={doc.id}
          onSite={site.updateSite} onOpen={docs.open} onRename={docs.rename} onDelete={(id: string) => deletePage(id, false)} onNew={() => docs.create()} onClose={() => setAllPages(false)}
        />
      )}
      <TryAnotherPicker tryAnother={tryAnother} doc={doc} pack={pack} placeholders={derived.placeholders} captions={derived.captions} />
      {exporter.previewing && <Preview html={exporter.preview} onExit={exporter.closePreview} />}
    </div>
  );
}

function useDrops(doc: EditorDoc, editing: Editing, placement: Placement | undefined, add: DropActions['add']) {
  const { moveToSlot, moveBeside, addBeside } = editing.edits;
  const drop = useMemo<DropActions>(() => ({
    slotOf: (at) => insertionIndex(doc, at, undefined), move: moveToSlot, add, moveBeside, addBeside,
  }), [doc, moveToSlot, add, moveBeside, addBeside]);
  const dropContext = useMemo(() => placement && dropContextOf(doc, placement, heuristicKey(doc.heuristic), PAGE_PADDING), [doc, placement]);
  const subjectOf = useCallback((id: string) => dropSubjectOf(doc, id), [doc]);
  return { drop, dropContext, subjectOf };
}

function EmptyPage({ onAdd }: { onAdd(): void }) {
  return (
    <div className="lp-empty">
      <p>This page is empty.</p>
      <button type="button" className="btn primary" onClick={onAdd}>Start writing</button>
    </div>
  );
}
