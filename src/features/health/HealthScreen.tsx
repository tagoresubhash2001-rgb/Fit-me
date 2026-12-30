import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Activity, Pill } from 'lucide-react';
import { Button } from '../../components/ui';
import { WebDeviceNotice } from './WebDeviceNotice';
import { RangeFilter } from './RangeFilter';
import { CaloriesBurnedCard } from './CaloriesBurnedCard';
import { HeartRateCard } from './HeartRateCard';
import { StressCard } from './StressCard';
import { SleepOverviewCard } from './SleepOverviewCard';
import { HealthMetricsCard } from './HealthMetricsCard';
import { WorkoutHeartCard } from './WorkoutHeartCard';

/**
 * Focused Health Overview (`/health`):
 * Hierarchy: Calories Burned (primary) -> Heart Rate -> Stress -> Sleep -> Other supported indicators.
 * Water, Weight, Steps and Progress live on their dedicated Home-linked screens (`/water`, `/weight`, `/steps`, `/progress`).
 */
export default function HealthScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <div className="stagger flex flex-col gap-4" id="health-overview-screen">
      <div className="card-enter flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-display text-ink">{t('health.title')}</h1>
        <div className="flex flex-wrap gap-2">
          <Button id="open-glucose" variant="secondary" icon={<Activity className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={() => navigate('/glucose')}>
            {t('glucose.open')}
          </Button>
          <Button id="open-medicines" variant="secondary" icon={<Pill className="h-[18px] w-[18px]" strokeWidth={1.75} />} onClick={() => navigate('/medicines')}>
            {t('meds.open')}
          </Button>
        </div>
      </div>

      <WebDeviceNotice />

      <div className="card-enter flex justify-end">
        <RangeFilter className="md:w-80" />
      </div>

      <div className="stagger page-enter grid grid-cols-1 items-start gap-4 md:grid-cols-2 md:gap-5">
        <CaloriesBurnedCard />
        <HeartRateCard />
        <StressCard />
        <SleepOverviewCard />
        <HealthMetricsCard />
        <WorkoutHeartCard />
      </div>
    </div>
  );
}
