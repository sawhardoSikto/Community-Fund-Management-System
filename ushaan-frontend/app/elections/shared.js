export const labels = { open: 'ভোট চলছে', draft: 'খসড়া', closed: 'ফলাফল' };
export const liveInterval = active => active ? 10000 : 30000;

export const bn = value => value.toLocaleString('bn-BD', { maximumFractionDigits: 1 });
export const positionKey = name => name.trim().replace(/\s+/g, ' ').normalize().toLowerCase();

const dhakaTime = new Intl.DateTimeFormat('bn-BD', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Dhaka',
});
export const when = value => dhakaTime.format(new Date(value));

export function errorMessage(error) {
  const message = error.response?.data?.message;
  if (Array.isArray(message)) return message.join(' · ');
  return error.response?.status < 500 && message
    ? message : 'সার্ভারের উত্তর পাওয়া যায়নি। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।';
}
