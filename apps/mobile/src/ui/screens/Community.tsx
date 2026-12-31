import { useState } from 'react';
import { ApiError } from '../../api/WhistleApi';
import type { Nearby } from '../../domain/types';
import { useStrings } from '../../i18n';
import { AlertRow } from '../AlertNotice';
import { useApp, useStore } from '../AppContext';
import { Badge, Page, Panel, Row, Txt } from '../parts';
import { usePolled } from '../usePolled';

export function CommunityScreen() {
  const t = useStrings();
  const { api, alerts, settings } = useApp().services;
  const receiving = useStore(settings)?.receive_alerts !== false;
  const { items } = useStore(alerts);
  const [nearby, setNearby] = useState<Nearby | 'loading' | 'failed'>('loading');
  usePolled(async () => {
    try {
      setNearby(await api.getNearby());
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      // An old number would look like a current one.
      setNearby('failed');
    }
  }, 10_000);

  const text =
    nearby === 'loading'
      ? t.common.loading
      : nearby === 'failed'
        ? t.common.noConnection
        : !nearby.available
          ? receiving
            ? t.community.noPlace
            : t.community.off
          : t.community.nearby(nearby.radius_mi, nearby.count);
  return (
    <Page>
      <Txt kind="title">{t.community.title}</Txt>
      <Panel>
        <Badge icon="people" size={56} />
        <Txt kind="heading" testID="nearby">
          {text}
        </Txt>
        <Txt kind="note">{t.community.nearbyNote}</Txt>
      </Panel>
      {items.length > 0 ? (
        <>
          <Txt kind="heading">{t.community.alerts}</Txt>
          <Panel>
            {items.map((item) => (
              <AlertRow key={item.alert.id} item={item} />
            ))}
          </Panel>
        </>
      ) : null}
      <Txt kind="heading">{t.community.later}</Txt>
      <Panel>
        <Row icon="info" text={t.community.followUp} dim />
        <Row icon="pin" text={t.community.places} dim />
        <Row icon="shield" text={t.community.ai} dim />
      </Panel>
    </Page>
  );
}
