import {
  formatLocalDate,
  getDaysFromSurgery,
  getPhaseById,
  GRAFT_LABELS,
  SWELLING_LABELS,
} from './rehabEngine';
import type { DailyLog, PatientProfile, RehabProtocol } from '../types/rehab';

/**
 * 纯 Canvas 绘制高清 2x 复诊 3 分钟摘要长图，零外部依赖，兼容 iOS 保存相册。
 */
export function renderClinicSummaryPng(
  profile: PatientProfile,
  protocol: RehabProtocol,
  logs: DailyLog[],
  today = formatLocalDate(),
): string {
  const width = 780;
  const recent = [...logs].sort((a, b) => a.date.localeCompare(b.date)).slice(-10);
  const tableRows = [...recent].reverse().slice(0, 7);
  const height = 650 + Math.max(tableRows.length, 1) * 44;
  const dpr = 2;

  const canvas = document.createElement('canvas');
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('浏览器不支持 Canvas 绘图');

  ctx.scale(dpr, dpr);

  // 背景
  ctx.fillStyle = '#F6F8FA';
  ctx.fillRect(0, 0, width, height);

  // 主卡片
  const pad = 32;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#DCE3EC';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(pad, pad, width - pad * 2, height - pad * 2, 12);
  ctx.fill();
  ctx.stroke();

  const left = pad + 28;
  const right = width - pad - 28;
  let y = pad + 42;

  const phase = getPhaseById(protocol, profile.activePhaseId);
  const days = getDaysFromSurgery(profile.surgeryDate, today);
  const stageText =
    profile.mode === 'prehab' || days === null || days < 0
      ? days !== null && days < 0
        ? `术前准备期 · 距手术 ${Math.abs(days)} 天`
        : '术前准备期（尚未手术）'
      : `术后第 ${days} 天（第 ${Math.floor(days / 7) + 1} 周）`;

  // 顶栏标题
  ctx.fillStyle = '#0F6B75';
  ctx.font = '600 13px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText('ACL REHAB CLINICAL SUMMARY', left, y);

  ctx.fillStyle = '#64748B';
  ctx.textAlign = 'right';
  ctx.fillText(`生成日期 ${today}`, right, y);
  ctx.textAlign = 'left';

  y += 30;
  ctx.fillStyle = '#14191F';
  ctx.font = '600 24px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText('前交叉韧带居家康复复诊摘要', left, y);

  y += 28;
  ctx.fillStyle = '#475569';
  ctx.font = '400 15px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText(
    `${profile.affectedSide === 'left' ? '左膝' : '右膝'}  |  ${stageText}  |  ${phase.title}`,
    left,
    y,
  );

  y += 24;
  ctx.fillStyle = profile.hasMeniscusRepair ? '#9A3412' : '#475569';
  ctx.font = '500 14px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText(
    `半月板缝合保护：${profile.hasMeniscusRepair ? '已开启' : '未开启'}   ·   移植物：${GRAFT_LABELS[profile.graftType]}`,
    left,
    y,
  );

  // 分隔线
  y += 20;
  ctx.strokeStyle = '#E2E7EE';
  ctx.beginPath();
  ctx.moveTo(left, y);
  ctx.lineTo(right, y);
  ctx.stroke();

  // 趋势图区
  y += 28;
  ctx.fillStyle = '#14191F';
  ctx.font = '600 16px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText('近期屈膝角度（°）与疼痛（VAS 0–10）趋势', left, y);

  const chartTop = y + 18;
  const chartHeight = 160;
  const chartWidth = right - left;

  ctx.fillStyle = '#F8FAFC';
  ctx.strokeStyle = '#E2E7EE';
  ctx.beginPath();
  ctx.roundRect(left, chartTop, chartWidth, chartHeight, 8);
  ctx.fill();
  ctx.stroke();

  // 参考网格
  for (let i = 1; i <= 3; i += 1) {
    const gy = chartTop + (chartHeight / 4) * i;
    ctx.strokeStyle = '#E8EEF5';
    ctx.beginPath();
    ctx.moveTo(left + 12, gy);
    ctx.lineTo(right - 12, gy);
    ctx.stroke();
  }

  const flexPoints = recent
    .map((log, idx) => ({ idx, val: log.flexionDeg, date: log.date.slice(5) }))
    .filter((p): p is { idx: number; val: number; date: string } => p.val !== null);
  const painPoints = recent
    .map((log, idx) => ({ idx, val: log.painVas }))
    .filter((p): p is { idx: number; val: number } => p.val !== null);

  const count = Math.max(recent.length, 2);
  const getX = (idx: number) => left + 34 + (idx / (count - 1)) * (chartWidth - 68);

  if (flexPoints.length > 0) {
    ctx.strokeStyle = '#0F6B75';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    flexPoints.forEach((pt, i) => {
      const px = getX(pt.idx);
      const py = chartTop + chartHeight - 24 - (Math.min(Math.max(pt.val, 0), 150) / 150) * (chartHeight - 44);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();

    flexPoints.forEach((pt) => {
      const px = getX(pt.idx);
      const py = chartTop + chartHeight - 24 - (Math.min(Math.max(pt.val, 0), 150) / 150) * (chartHeight - 44);
      ctx.fillStyle = '#0F6B75';
      ctx.beginPath();
      ctx.arc(px, py, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0F6B75';
      ctx.font = '600 12px -apple-system, sans-serif';
      ctx.fillText(`${pt.val}°`, px - 12, py - 8);
    });
  } else {
    ctx.fillStyle = '#64748B';
    ctx.font = '400 14px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('暂无屈膝角度记录', left + 24, chartTop + chartHeight / 2);
  }

  if (painPoints.length > 0) {
    ctx.strokeStyle = '#C2410C';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    painPoints.forEach((pt, i) => {
      const px = getX(pt.idx);
      const py = chartTop + chartHeight - 24 - (Math.min(Math.max(pt.val, 0), 10) / 10) * (chartHeight - 44);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 图例
  const legendY = chartTop + chartHeight + 22;
  ctx.fillStyle = '#0F6B75';
  ctx.fillRect(left, legendY - 8, 14, 3);
  ctx.fillStyle = '#475569';
  ctx.font = '400 13px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText('屈膝角度（0–150°）', left + 20, legendY - 2);

  ctx.fillStyle = '#C2410C';
  ctx.fillRect(left + 170, legendY - 8, 14, 3);
  ctx.fillStyle = '#475569';
  ctx.fillText('疼痛评分 VAS（0–10，虚线）', left + 190, legendY - 2);

  // 明细表
  y = legendY + 34;
  ctx.fillStyle = '#14191F';
  ctx.font = '600 16px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText('最近 7 次记录明细', left, y);

  y += 16;
  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(left, y, chartWidth, 34);
  ctx.fillStyle = '#334155';
  ctx.font = '600 13px -apple-system, "PingFang SC", sans-serif';
  const cols = [left + 12, left + 145, left + 255, left + 365, left + 465, left + 565];
  ['日期', '伸直差值', '屈膝角度', '疼痛 VAS', '肿胀状态', '打卡动作'].forEach((h, i) => {
    ctx.fillText(h, cols[i], y + 22);
  });

  y += 34;
  if (tableRows.length === 0) {
    ctx.fillStyle = '#64748B';
    ctx.font = '400 14px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('尚未录入每日临床数据', left + 12, y + 28);
    y += 44;
  } else {
    tableRows.forEach((log) => {
      const done = Object.values(log.exercises).filter((e) => e.completedSets > 0).length;
      ctx.strokeStyle = '#E8EEF5';
      ctx.beginPath();
      ctx.moveTo(left, y + 42);
      ctx.lineTo(right, y + 42);
      ctx.stroke();

      ctx.fillStyle = '#14191F';
      ctx.font = '400 14px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(log.date, cols[0], y + 27);
      ctx.fillText(log.extensionDeficitDeg !== null ? `${log.extensionDeficitDeg}°` : '-', cols[1], y + 27);
      ctx.fillText(log.flexionDeg !== null ? `${log.flexionDeg}°` : '-', cols[2], y + 27);
      ctx.fillText(log.painVas !== null ? `${log.painVas} / 10` : '-', cols[3], y + 27);
      ctx.fillText(log.swelling ? SWELLING_LABELS[log.swelling] : '-', cols[4], y + 27);
      ctx.fillText(`${done} 项`, cols[5], y + 27);
      y += 44;
    });
  }

  // 免责脚注
  ctx.fillStyle = '#64748B';
  ctx.font = '400 12px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText('数据由患者本人居家测量并纯本地保存，仅作复诊沟通参考，不替代主刀医生及康复师评估。', left, height - pad - 20);

  return canvas.toDataURL('image/png');
}
