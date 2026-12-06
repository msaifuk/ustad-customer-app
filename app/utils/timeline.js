import { slotLabel } from './slots';
import { t } from './i18n';

// Words for each step of a booking's timeline (customer side).
const LABELS = {
  booked: '📝 Booking ki',
  assigned: '👷 Worker mil gaya',
  reassigned: '🔄 Doosra worker assign hua',
  waiting: '⏳ Naye worker ka intezar',
  accepted: '✅ Worker ne job accept ki',
  on_the_way: '🚗 Worker raste mein hai',
  arrived: '📍 Worker pohanch gaya',
  in_progress: '🔧 Kaam shuru hua',
  completed: '🎉 Kaam mukammal',
};

export function stepLabel(step) {
  if (step.type === 'booked' && step.scheduled) return t('📅 Baad ke liye booking ki');
  if (step.type === 'cancelled') {
    if (step.by === 'customer') return t('❌ Aap ne cancel ki');
    return t('❌ Booking cancel ho gayi');
  }
  return t(LABELS[step.type] || step.type);
}

export function stepTime(step, now = new Date()) {
  return step.at ? slotLabel(step.at, now) : '';
}
