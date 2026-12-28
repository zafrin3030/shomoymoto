import { useMemo } from 'react';
import {
  AlarmClock,
  BellOff,
  BellRing,
  CalendarClock,
  MapPin,
  Repeat,
  Trash2,
  Volume2,
} from 'lucide-react';
import { usePreferences, useToast } from '../../app/providers';
import {
  cleanOptionalRoom,
  formatAlarmRepeatLabel,
  getEffectiveAlarmTriggerMs,
  useAlarms,
  WAKE_ALARM_AVAILABLE,
  type AlarmRecord,
} from '../../lib/alarms';
import { Button } from '../../components/ui/Primitives';
import { PageHeader, StatTile, SurfaceCard } from '../../components/ui/PageSystem';

function formatAlarmCountdown(triggerAtMs: number, nowMs: number, isBn: boolean): string {
  const diffMs = triggerAtMs - nowMs;
  if (diffMs <= 0) return isBn ? 'এখনই বাজবে' : 'Due now';
  const totalMin = Math.round(diffMs / 60_000);
  if (totalMin < 60) return isBn ? `${totalMin} মি বাকি` : `In ${totalMin}m`;
  const totalHrs = Math.floor(totalMin / 60);
  const remMin = totalMin % 60;
  if (totalHrs < 24) {
    return isBn
      ? remMin > 0
        ? `${totalHrs}ঘ ${remMin}মি`
        : `${totalHrs} ঘণ্টা`
      : remMin > 0
        ? `In ${totalHrs}h ${remMin}m`
        : `In ${totalHrs}h`;
  }
  const days = Math.floor(totalHrs / 24);
  const hrs = totalHrs % 24;
  return isBn
    ? hrs > 0
      ? `${days} দিন ${hrs}ঘ`
      : `${days} দিন`
    : hrs > 0
      ? `In ${days}d ${hrs}h`
      : `In ${days}d`;
}

export function AlarmsPage() {
  const { language } = usePreferences();
  const isBn = language === 'bn';
  const { pushToast } = useToast();
  const { alarms, toggleAlarmEnabled, removeAlarm, triggerTestAlarm } = useAlarms();

  const visibleAlarms = useMemo(
    () =>
      alarms
        .filter((a) => !a.isTest && (WAKE_ALARM_AVAILABLE || a.sourceType !== 'wake'))
        .slice()
        .sort((a, b) => {
          if (a.enabled !== b.enabled) return a.enabled ? -1 : 1;
          return getEffectiveAlarmTriggerMs(a) - getEffectiveAlarmTriggerMs(b);
        }),
    [alarms],
  );

  const activeCount = useMemo(
    () => visibleAlarms.filter((a) => a.enabled).length,
    [visibleAlarms],
  );
  const repeatingCount = useMemo(
    () => visibleAlarms.filter((a) => a.enabled && (a.repeat === 'daily' || a.repeat === 'weekdays')).length,
    [visibleAlarms],
  );

  const getTypeBadge = (alarm: AlarmRecord) => {
    if (alarm.sourceType === 'wake') return isBn ? 'ওয়েক-আপ' : 'Wake-Up';
    if (alarm.sourceType === 'exam') return isBn ? 'পরীক্ষার আগে' : 'Before Exam';
    if (alarm.sourceType === 'event') return isBn ? 'ইভেন্ট' : 'Event';
    return isBn ? 'টাস্ক' : 'Task';
  };

  const nowMs = Date.now();

  return (
    <div className="space-y-6">
      <PageHeader
        title={isBn ? 'অ্যালার্ম' : 'Alarms'}
        subtitle={
          isBn
            ? 'পরীক্ষা ও টাস্কের অ্যালার্ম এখানে দেখুন। ওয়েক-আপ অ্যালার্ম এখন unavailable।'
            : 'Set wake-up alarms for any future date with repeat options, loud sound, vibration, and snooze.'
        }
        action={
          <Button variant="lime" onClick={() => triggerTestAlarm(isBn)}>
            <Volume2 className="h-4 w-4" aria-hidden="true" />
            {isBn ? 'অ্যালার্ম পরীক্ষা' : 'Test alarm'}
          </Button>
        }
      />

      {/* Summary Stats */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <StatTile
          label={isBn ? 'চালু অ্যালার্ম' : 'Active alarms'}
          value={activeCount}
          tone="done"
        />
        <StatTile
          label={isBn ? 'রিপিট চালু' : 'Repeating'}
          value={repeatingCount}
          hint={isBn ? 'প্রতিদিন / সোম–শুক্র' : 'Daily / Weekdays'}
        />
      </section>

      {/* Main 2-column Desktop / Stacked Mobile Planable Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1.25fr]">
        {/* Left: Wake-up alarm currently unavailable */}
        <SurfaceCard padding="p-6" className="space-y-5">
          <div className="flex items-start gap-3">
            <span className="bg-brand-gradient flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white shadow-[0_8px_20px_-6px_rgba(30,136,229,0.5)]">
              <AlarmClock className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-[18px] leading-[24px] font-semibold">
                {isBn ? 'ওয়েক-আপ অ্যালার্ম' : 'Wake-Up Alarm'}
              </h2>
              <p className="mt-1 text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
                {isBn
                  ? 'ওয়েক-আপ অ্যালার্ম এখন unavailable।'
                  : 'Wake-up alarm is currently unavailable.'}
              </p>
            </div>
          </div>
          <div className="rounded-[22px] border border-[#DCE6EF] bg-[#F4F7FA] p-4 text-[13px] leading-[1.55] text-[#5B7186] dark:border-[#1B3350] dark:bg-[#050D1A] dark:text-[#9FB3C8]">
            {isBn
              ? 'ঘুম থেকে ওঠার জন্য আপাতত ফোনের নিজের Clock অ্যালার্ম ব্যবহার করুন। পরীক্ষা ও টাস্কের অ্যালার্ম আগের মতোই কাজ করবে।'
              : 'For waking up, please use your phone Clock alarm for now. Exam and task alarms keep working as before.'}
          </div>
        </SurfaceCard>

        {/* Right: Upcoming & Scheduled Alarms List */}
        <div className="space-y-4">
          <SurfaceCard padding="p-6" altWave>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[18px] leading-[24px] font-semibold">
                {isBn ? 'আসন্ন অ্যালার্মসমূহ' : 'Upcoming Alarms'}
              </h2>
              <span className="text-[12px] font-semibold text-[#5B7186] dark:text-[#9FB3C8]">
                {visibleAlarms.length} {isBn ? 'টি' : visibleAlarms.length === 1 ? 'alarm' : 'alarms'}
              </span>
            </div>

            {visibleAlarms.length === 0 ? (
              <div className="mt-6 rounded-[24px] border border-dashed border-[#DCE6EF] px-5 py-8 text-center dark:border-[#1B3350]">
                <AlarmClock className="mx-auto h-8 w-8 text-[#1E88E5] dark:text-[#29B6F6]" aria-hidden="true" />
                <p className="mt-3 text-[15px] font-semibold">
                  {isBn ? 'কোনো অ্যালার্ম সেট করা নেই' : 'No alarms scheduled yet'}
                </p>
                <p className="mt-1 text-[13px] text-[#5B7186] dark:text-[#9FB3C8]">
                  {isBn
                    ? 'টাস্ক বা পরীক্ষা যোগ করলে তার অ্যালার্ম এখানে দেখা যাবে।'
                    : 'Add a task or exam and its alarm will appear here.'}
                </p>
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-[#DCE6EF] dark:divide-[#1B3350]">
                {visibleAlarms.map((alarm) => {
                  const triggerMs = getEffectiveAlarmTriggerMs(alarm);
                  const room = cleanOptionalRoom(alarm.room);
                  const whenLabel = new Date(triggerMs).toLocaleString(
                    isBn ? 'bn-BD' : 'en-US',
                    {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    },
                  );

                  return (
                    <li
                      key={alarm.id}
                      className={`flex flex-col justify-between gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center ${
                        !alarm.enabled ? 'opacity-65' : ''
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full bg-[#1E88E5]/12 px-2.5 py-0.5 text-[11px] font-bold text-[#1565C0] dark:bg-[#29B6F6]/18 dark:text-[#7DD3FC]">
                            {getTypeBadge(alarm)}
                          </span>
                          {alarm.repeat && alarm.repeat !== 'once' && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#DCE6EF] px-2.5 py-0.5 text-[11px] font-semibold text-[#334E68] dark:border-[#1B3350] dark:text-[#C7DEEE]">
                              <Repeat className="h-3 w-3" aria-hidden="true" />
                              {formatAlarmRepeatLabel(alarm.repeat, isBn)}
                            </span>
                          )}
                          {alarm.enabled && (
                            <span className="text-[11px] font-semibold text-[#0F7A46] dark:text-[#32D583]">
                              {formatAlarmCountdown(triggerMs, nowMs, isBn)}
                            </span>
                          )}
                        </div>

                        <p className="break-words text-[16px] font-semibold text-[#102A43] dark:text-white">
                          {alarm.title}
                        </p>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[#5B7186] dark:text-[#9FB3C8]">
                          <span className="inline-flex items-center gap-1">
                            <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                            {whenLabel}
                          </span>
                          {room && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                              {room}
                            </span>
                          )}
                          {alarm.sourceType === 'exam' && (
                            <span>
                              {isBn ? 'পরীক্ষা শুরুতে চুপ' : 'Silent at exam start'}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            toggleAlarmEnabled(alarm.id);
                            pushToast(
                              alarm.enabled
                                ? isBn
                                  ? 'অ্যালার্ম বন্ধ হয়েছে।'
                                  : 'Alarm turned off.'
                                : isBn
                                  ? 'অ্যালার্ম চালু হয়েছে।'
                                  : 'Alarm turned on.',
                              'info',
                            );
                          }}
                          className={`inline-flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-[12px] font-semibold transition-colors ${
                            alarm.enabled
                              ? 'border-transparent bg-brand-gradient text-white shadow-[0_6px_16px_-6px_rgba(30,136,229,0.5)]'
                              : 'border-[#DCE6EF] bg-[#F4F7FA] text-[#5B7186] dark:border-[#1B3350] dark:bg-[#050D1A] dark:text-[#9FB3C8]'
                          }`}
                        >
                          {alarm.enabled ? (
                            <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>{alarm.enabled ? (isBn ? 'চালু' : 'On') : isBn ? 'বন্ধ' : 'Off'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            removeAlarm(alarm.id);
                            pushToast(isBn ? 'অ্যালার্ম মুছে ফেলা হয়েছে।' : 'Alarm deleted.', 'info');
                          }}
                          aria-label={`Delete alarm ${alarm.title}`}
                          className="flex h-10 w-10 items-center justify-center rounded-full border border-[#DCE6EF] text-[#5B7186] hover:text-[#102A43] dark:border-[#1B3350] dark:text-[#9FB3C8] dark:hover:text-white"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </SurfaceCard>

          {/* Honest reminder note in simple words */}
          <div className="surface-card border border-[#DCE6EF] bg-[#FFFFFF] p-5 text-[13px] leading-[1.55] text-[#5B7186] dark:border-[#1B3350] dark:bg-[#0C1B2E] dark:text-[#C7DEEE]">
            <p className="font-semibold text-[#102A43] dark:text-white">
              {isBn ? 'গুরুত্বপূর্ণ তথ্য:' : 'Good to know:'}
            </p>
            <p className="mt-1">
              {isBn
                ? 'সময়মতো খোলা বা ফোনে ইনস্টল করা থাকলে অ্যালার্মের শব্দ ও ভাইব্রেশন বাজবে। ফোন Silent বা Do Not Disturb মোডে থাকলে কিংবা অ্যাপ পুরোপুরি বন্ধ থাকলে শব্দ নাও বাজতে পারে — পাশাপাশি Google Calendar ও অ্যাপ নোটিফিকেশন চালু রাখুন। পরীক্ষার অ্যালার্ম শুধু পরীক্ষার আগেই বাজবে, পরীক্ষা শুরু হলে নিজে থেকেই চুপ হয়ে যাবে।'
                : 'Sound and vibration play while সময়মতো is open or installed. Phone Silent mode or completely closing the app may stop alarm sound — keep Google Calendar & App Notifications active alongside alarms. Exam alarms ring before the exam only and stay silent at exam start.'}
            </p>
          </div>
        </div>
      </div>

    </div>
  );
}
