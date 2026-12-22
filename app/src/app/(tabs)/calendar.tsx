import { ComingSoon } from '@/components/ComingSoon';
import { t } from '@/i18n';

export default function CalendarScreen() {
  return <ComingSoon title={t('tabCalendar')} body={t('comingCalendar')} icon="calendar" />;
}
