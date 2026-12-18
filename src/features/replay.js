// ==========================================
// 10. BAR REPLAY ENGINE
// ==========================================
let isReplayActive = false, isPickingReplayPoint = false, isReplayPlaying = false;
let replayTimer = null, replayCursorIdx = null, replayFullSnapshot = null;

function toggleReplayMode() {
  if (isReplayActive) { exitReplayMode(); return; }
  const candles = fullTickerJson?.[activeChartTF]?.candles;
  if (!candles || candles.length < 20) {
    showToast('Data candle belum cukup untuk Bar Replay.');
    return;
  }
  isReplayActive = true;
  replayFullSnapshot = JSON.parse(JSON.stringify(fullTickerJson[activeChartTF]));
  replayCursorIdx = Math.max(15, candles.length - 30);

  const btn = document.getElementById('btn-replay-mode');
  btn.classList.add('t-accent-bg');
  btn.classList.remove('t-bg-sub', 't-text-muted');
  document.getElementById('replay-control-bar').classList.remove('hidden');

  applyReplaySlice();
  armReplayCutPoint();
}

function armReplayCutPoint() {
  isPickingReplayPoint = true;
  stopReplayPlay();
  document.getElementById('btn-replay-pick').classList.add('ring-2', 'ring-white');
  showToast('Klik salah satu candle di chart untuk memotong masa depan.');
}

function applyReplaySlice() {
  if (!isReplayActive || !replayFullSnapshot?.candles) return;
  const maxIdx = replayFullSnapshot.candles.length - 1;
  replayCursorIdx = Math.max(1, Math.min(maxIdx, replayCursorIdx));

  const slicedCandles = replayFullSnapshot.candles.slice(0, replayCursorIdx + 1);
  const slicedVol = (replayFullSnapshot.volume || []).slice(0, replayCursorIdx + 1);
  const slicedFlow = Array.isArray(replayFullSnapshot.flow_proxy) ? replayFullSnapshot.flow_proxy.slice(0, replayCursorIdx + 1) : [];

  currentChartData = { ...replayFullSnapshot, candles: slicedCandles, volume: slicedVol, flow_proxy: slicedFlow };
  candleSeries.setData(slicedCandles);
  volumeSeries.setData(slicedVol.map(v => ({ time: v.time, value: v.value, color: v.isUp ? appearance.bodyUp + '55' : appearance.bodyDown + '55' })));
  flowProxySeries.setData(slicedFlow);

  document.getElementById('replay-progress-lbl').textContent =
    `${replayCursorIdx + 1}/${replayFullSnapshot.candles.length} (${slicedCandles[slicedCandles.length - 1].time})`;
  recomputeIndicators();
}

function stepReplayBar(delta) {
  if (!isReplayActive || !replayFullSnapshot?.candles) return;
  stopReplayPlay();
  const nextIdx = replayCursorIdx + delta;
  if (nextIdx >= replayFullSnapshot.candles.length) {
    exitReplayMode();
    showToast('Replay selesai — kembali ke bar terakhir.');
    return;
  }
  replayCursorIdx = Math.max(1, nextIdx);
  applyReplaySlice();
}

function stopReplayPlay() {
  isReplayPlaying = false;
  clearInterval(replayTimer);
  replayTimer = null;
  const btn = document.getElementById('btn-replay-play');
  if (btn) btn.textContent = 'PLAY';
}

function updateReplaySpeed() {
  if (isReplayPlaying) { stopReplayPlay(); toggleReplayPlay(); }
}

function toggleReplayPlay() {
  if (!isReplayActive || !replayFullSnapshot?.candles) return;
  if (isReplayPlaying) { stopReplayPlay(); return; }
  isReplayPlaying = true;
  isPickingReplayPoint = false;
  document.getElementById('btn-replay-pick').classList.remove('ring-2', 'ring-white');
  const btn = document.getElementById('btn-replay-play');
  if (btn) btn.textContent = 'PAUSE';

  const ms = parseInt(document.getElementById('replay-speed').value, 10) || 400;
  replayTimer = setInterval(() => {
    if (replayCursorIdx + 1 >= replayFullSnapshot.candles.length) {
      exitReplayMode();
      showToast('Replay selesai.');
      return;
    }
    replayCursorIdx += 1;
    applyReplaySlice();
  }, ms);
}

function exitReplayMode() {
  stopReplayPlay();
  isPickingReplayPoint = false;
  isReplayActive = false;
  document.getElementById('btn-replay-pick')?.classList.remove('ring-2', 'ring-white');
  document.getElementById('replay-control-bar')?.classList.add('hidden');
  const btn = document.getElementById('btn-replay-mode');
  if (btn) { btn.classList.remove('t-accent-bg'); btn.classList.add('t-bg-sub', 't-text-muted'); }
  if (fullTickerJson?.[activeChartTF]) {
    currentChartData = fullTickerJson[activeChartTF];
    candleSeries.setData(currentChartData.candles);
    volumeSeries.setData((currentChartData.volume || []).map(v => ({ time: v.time, value: v.value, color: v.isUp ? appearance.bodyUp + '55' : appearance.bodyDown + '55' })));
    flowProxySeries.setData(Array.isArray(currentChartData.flow_proxy) ? currentChartData.flow_proxy : []);
    recomputeIndicators();
  }
  replayFullSnapshot = null;
  replayCursorIdx = null;
}
