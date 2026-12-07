/** The editor: pages and view controls on top, the block list on the left, the laid-out page on the right. */
import type { Block } from '@storefront/layout';
import { useCallback, useMemo, useState } from 'react';
import { newId } from '../ids';
import { heuristicFromKey, heuristicKey } from '../model/doc';
import { setHeuristic } from '../model/edits';
import { placeLayout } from '../model/geometry';
import { MAX_WIDTH, MIN_WIDTH } from '../model/limits';
import { derivePage } from '../model/page';
import { randomDoc, sampleDoc } from '../model/samples';
import { BlockList } from './BlockList';
import { Canvas } from './Canvas';
import { PageBar } from './PageBar';
import { StatusLine } from './StatusLine';
import { browserStorage } from './browserStorage';
import { useBlockActions } from './useBlockActions';
import { useDocuments } from './useDocuments';
import { useLayout } from './useLayout';
import { useView } from './useView';
import { ViewBar, type VerifyState } from './ViewBar';

const storage = browserStorage();

export function App() {
  const docs = useDocuments(storage);
  const { doc, change } = docs;
  const derived = useMemo(() => derivePage(doc), [doc]);
  const live = useLayout(derived.page);
  const editing = useBlockActions(change);
  const view = useView();
  const [verify, setVerify] = useState<VerifyState>({ status: 'idle' });

  const solved = live.state.page;
  const blocks = useMemo(() => new Map<string, Block>((solved?.blocks ?? []).map((b) => [b.id, b])), [solved]);
  const placement = useMemo(() => {
    const layout = live.state.layout;
    if (!layout || !solved) return undefined;
    return placeLayout(layout, blocks, solved.heuristic, view.width);
  }, [live.state.layout, solved, blocks, view.width]);

  const onPanelWidth = useCallback((panel: number) => view.setPanelWidth(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.floor(panel)))), [view]);

  const runVerify = (): void => {
    setVerify({ status: 'running' });
    const start = performance.now();
    live.verify().then(
      (report) => setVerify({ status: 'done', report, ms: performance.now() - start }),
      (error: unknown) => setVerify({ status: 'failed', message: error instanceof Error ? error.message : String(error) }),
    );
  };

  return (
    <div className="app">
      <header className="top">
        <PageBar
          pages={docs.pages}
          currentId={doc.id}
          title={doc.title}
          save={docs.save}
          onOpen={docs.open}
          onNew={() => docs.create()}
          onRename={(title) => change((d) => ({ ...d, title }))}
          onDelete={() => docs.remove(doc.id)}
          onSample={() => docs.create({ ...sampleDoc(newId('p')) })}
          onRandom={(n, seed) => docs.create(randomDoc(newId('p'), { seed, blocks: n }))}
        />
        <ViewBar
          heuristicKey={heuristicKey(doc.heuristic)}
          width={view.width}
          fit={view.fit}
          deviceId={view.deviceId}
          outlines={view.outlines}
          verify={verify}
          onHeuristic={(key) => change((d) => setHeuristic(d, heuristicFromKey(key)))}
          onWidth={view.setWidth}
          onFit={view.setFit}
          onDevice={view.setDevice}
          onOutlines={view.setOutlines}
          onVerify={runVerify}
        />
      </header>
      {docs.save.status === 'failed' && <div className="banner" role="alert" data-testid="save-error">{docs.save.message}</div>}
      <main className="body">
        <aside className="side">
          {editing.notice && <div className="banner" role="alert">{editing.notice}</div>}
          <BlockList
            blocks={doc.blocks}
            problems={derived.problems}
            focusId={editing.focusId}
            selectedId={editing.selectedId}
            actions={editing.actions}
            moveTo={editing.moveTo}
            append={editing.append}
          />
        </aside>
        <Canvas
          placement={placement}
          blocks={blocks}
          drawAll={view.drawAll}
          outlines={view.outlines}
          foldHeight={view.foldHeight}
          selected={editing.selectedId}
          onSelect={editing.select}
          onPanelWidth={onPanelWidth}
        >
          <StatusLine state={live.state} placement={placement} docBlocks={doc.blocks.length} laidOut={derived.page.blocks.length} />
        </Canvas>
      </main>
    </div>
  );
}
