import { useTranslation } from 'react-i18next';
import { useStageScale, STAGE_WIDTH, STAGE_HEIGHT } from '@/hooks/useStageScale';
import { useClaimSummary } from '@/api/claim/summary';
import { useBtclSummary } from '@/api/btcl/summary';
import { useMoldLifecycle } from '@/api/mold/summary';
import { useIpqcSummary } from '@/api/ipqc/lots';
import { useIqcSummary, useIqcLotCards } from '@/api/iqc/lots';
import { useOqcSummary, useOqcLotCards } from '@/api/oqc/lots';
import { usePlanProgress } from '@/api/plan/progress';
import { useDkmtSummary } from '@/api/dkmt/summary';
import { useWallIpqcDisplay, useWallMoldDisplay, useWallTargets } from '@/api/settings/settings';
import { toClaimData } from './blocks/claimMapper';
import { toBtclData } from './blocks/btclMapper';
import { toMoldData } from './blocks/moldMapper';
import { toIpqcData } from './blocks/ipqcMapper';
import { toIqcData } from './blocks/iqcMapper';
import { toOqcData } from './blocks/oqcMapper';
import { toPlanData } from './blocks/planMapper';
import { toEnvData } from './blocks/dkmtMapper';
import { currentMonthKey } from './blocks/monthBadge';
import WallHeader from './WallHeader';
import WallFooter from './WallFooter';
import BlockClaim from './blocks/BlockClaim';
import BlockBtcl from './blocks/BlockBtcl';
import IqcBlock from './blocks/IqcBlock';
import BlockMold from './blocks/BlockMold';
import BlockIpqc from './blocks/BlockIpqc';
import BlockOqc from './blocks/BlockOqc';
import BlockPlan from './blocks/BlockPlan';
import BlockEnv from './blocks/BlockEnv';
import './wall.css';

export default function WallPage() {
  const { t } = useTranslation();
  const scale = useStageScale();
  // Every wall tile is scoped to the CURRENT calendar month (title + figures), so the summary
  // queries pass this month explicitly rather than relying on each service's no-month fallback to the
  // latest month that has data. A current month with no data yet shows honest zeros — decision 2026-06-23.
  // (BTCL is already strict current-month server-side; Claim/Mold/Plan/ĐKMT are not month-scoped.)
  const month = currentMonthKey();
  const claim = useClaimSummary();
  const btcl = useBtclSummary();
  const mold = useMoldLifecycle();
  const ipqc = useIpqcSummary(month);
  const iqcSummary = useIqcSummary(month);
  // 2 latest-measurement dimensions: each row pairs a run-chart with a distribution histogram
  // (sharing one value axis), so it needs the full vertical room two tall rows give it.
  const iqcCards = useIqcLotCards(2);
  const oqcSummary = useOqcSummary(month);
  // 2 latest-measurement dimensions, same as IQC: each row pairs a run-chart with a distribution
  // histogram (sharing one value axis), so it needs the full vertical room two tall rows give it.
  const oqcCards = useOqcLotCards(2);
  const plan = usePlanProgress();
  const dkmt = useDkmtSummary();
  // "Mục tiêu" settings drive each block's target caption (and the BTCL gauge's green band).
  // Polls on the slow wall cadence so the kiosk reflects saved target changes without a reload.
  // Undefined while loading → each block falls back to its own mockup default.
  const targets = useWallTargets();
  // Ô Tuổi thọ khuôn: nhóm nào lên đầu + có hiện ô "Hết hạn" hay không (Cài đặt › Hiển thị khuôn).
  // Cùng cadence chậm như targets; undefined lúc đang tải → mặc định WARN + hiện đủ 3 ô.
  const moldDisplay = useWallMoldDisplay();
  // Cài đặt › Hiển thị IPQC: có hiện NG không. The tile waits for it (instead of defaulting to
  // "show") so a kiosk set to hide never flashes the NG count on reload; on error it falls back to
  // showing NG — never hide a real NG because a settings call failed.
  const ipqcDisplay = useWallIpqcDisplay();
  const ipqcShowNg = ipqcDisplay.data?.showNg ?? (ipqcDisplay.isError ? true : undefined);
  // The lot-card list (latest measurements + charts) is month-independent and must stay visible even
  // when the summary is still loading or errored — so render the tile when EITHER the summary or the
  // cards have data, and let the mapper zero-fill the gauge/KPIs if the summary is absent.
  const iqcWall =
    iqcSummary.data || iqcCards.data?.length ? toIqcData(iqcSummary.data, iqcCards.data ?? []) : null;
  const oqcWall =
    oqcSummary.data || oqcCards.data?.length ? toOqcData(oqcSummary.data, oqcCards.data ?? []) : null;
  return (
    <div style={{ width: '100vw', height: '100vh', overflow: 'hidden' }}>
      <div
        className="wall-stage"
        style={{
          width: STAGE_WIDTH,
          height: STAGE_HEIGHT,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
          position: 'absolute',
          left: '50%',
          top: '50%',
          marginLeft: -(STAGE_WIDTH * scale) / 2,
          marginTop: -(STAGE_HEIGHT * scale) / 2,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <WallHeader />
        {/*
          The ECharts height:100% chart in Block 06 can drive a resize feedback loop that inflates
          every panel over time. Two min-content floors must be clamped to 0 to break it:
          (1) `min-h-0` on this flex item, so the grid can't push `main` past its flex share; and
          (2) minmax(0, 1fr) tracks, NOT bare 1fr (= minmax(auto, 1fr)), so a row can't grow to its
          content's min-height. Together they give the chart a definite height instead of a loop.
        */}
        <main
          className="flex-1 min-h-0 grid gap-4 px-5"
          style={{ gridTemplateColumns: 'repeat(24, minmax(0, 1fr))', gridTemplateRows: 'repeat(2, minmax(0, 1fr))' }}
        >
          {/* 24 columns, not 12: the measurement tiles (IQC/OQC) needed a half-column more width than the
              12-col grid could express — its 160px step would have taken a THIRD of BTCL/KẾ HOẠCH ĐO away.
              At 24 the step is 80px, so IQC borrows half a column from BTCL and OQC half from KẾ HOẠCH ĐO.
              Column spans are otherwise the doubled 12-col ones, so every other tile is unchanged. */}
          {/* Row 1 — Claim 4u · BTCL 5u · IQC 9u · Mold 6u */}
          <BlockClaim data={claim.data ? toClaimData(claim.data, t) : null} gridArea="1 / 1 / 2 / 5" />
          <BlockBtcl  data={btcl.data ? toBtclData(btcl.data, t) : null} target={targets.data?.btclMaxDefectRate} operator={targets.data?.btclMaxDefectRateOp} gridArea="1 / 5 / 2 / 10" />
          <IqcBlock   data={iqcWall} target={targets.data?.iqcOkTarget} operator={targets.data?.iqcOkTargetOp} gridArea="1 / 10 / 2 / 19" />
          <BlockMold  data={mold.data ? toMoldData(mold.data, moldDisplay.data?.tilePriority) : null} showExpiredCard={moldDisplay.data?.showExpiredCard ?? true} gridArea="1 / 19 / 2 / 25" />
          {/* Row 2 — IPQC 6u · OQC 9u · Kế hoạch đo 5u · ĐKMT 4u */}
          <BlockIpqc  data={ipqc.data && ipqcShowNg !== undefined ? toIpqcData(ipqc.data, t, ipqcShowNg) : null} target={targets.data?.ipqcTarget} operator={targets.data?.ipqcTargetOp} gridArea="2 / 1 / 3 / 7" />
          <BlockOqc   data={oqcWall} target={targets.data?.oqcOkTarget} operator={targets.data?.oqcOkTargetOp} gridArea="2 / 7 / 3 / 16" />
          <BlockPlan  data={plan.data ? toPlanData(plan.data, t) : null} gridArea="2 / 16 / 3 / 21" />
          <BlockEnv   data={toEnvData(dkmt.data ?? null)} gridArea="2 / 21 / 3 / 25" />
        </main>
        <WallFooter />
      </div>
    </div>
  );
}
