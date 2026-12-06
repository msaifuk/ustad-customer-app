import { slotLabel } from './slots';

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
  if (step.type === 'booked' && step.scheduled) return '📅 Baad ke liye booking ki';
  if (step.type === 'cancelled') {
    if (step.by === 'customer') return '❌ Aap ne cancel ki';
    return '❌ Booking cancel ho gayi';
  }
  return LABELS[step.type] || step.type;
}

export function stepTime(step, now = new Date()) {
  return step.at ? slotLabel(step.at, now) : '';
}
