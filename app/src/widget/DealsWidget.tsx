import { HStack, Link, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  containerBackground,
  font,
  foregroundStyle,
  lineLimit,
  minimumScaleFactor,
  opacity,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

/** One promotion as the widget draws it. Every word is ready-made: the widget cannot translate or format. */
export interface WidgetDeal {
  id: string;
  shop: string;
  /** The big figure, "−40%", or an empty string when the offer has none. */
  figure: string;
  /** "up to" or "extra" for the figure, or an empty string. */
  qualifier: string;
  /** The offer in a few words: its title, or "Free delivery". */
  line: string;
  /** "ends today", "ends Sun", or an empty string when no end was announced. */
  ends: string;
  /** Opens this promotion in the app. */
  url: string;
}

export interface DealsWidgetProps {
  heading: string;
  /** The strongest first. The widget shows as many as its size holds. */
  deals: WidgetDeal[];
  /** How many promotions are live in all, for "+3 more". */
  total: number;
  /** "+{count} more" */
  more: string;
  /** Shown when there is nothing to list. */
  emptyTitle: string;
  emptyBody: string;
  /** Opens the app on Today. */
  url: string;
}

/**
 * The home screen widget: today's best sales from the shops you follow.
 *
 * This function does not run in the app. It is handed to the widget as text
 * and run there on its own, so it can use nothing from outside its own body:
 * no constant of this file, no helper, no translation. The pieces it draws
 * with (VStack, Text, font and the rest) are provided there under these names.
 * Comments are kept out of its body too, since the body travels as text.
 *
 * The ground is the pink surface of the app's main cards. A small widget shows
 * one promotion, a medium one three and a large one seven. In a row, a figure
 * such as "−40%" stands on the right with the offer's words under the shop's
 * name. An offer without a figure, such as free delivery, has its words there.
 */
const DealsWidget = (props: DealsWidgetProps, environment: WidgetEnvironment) => {
  'widget';

  const family = environment.widgetFamily ?? 'systemMedium';
  const white = '#FFFFFF';
  const surface = {
    type: 'linearGradient' as const,
    colors: ['#E8087F', '#DB0478', '#BE0067'],
    startPoint: { x: 0, y: 0 },
    endPoint: { x: 1, y: 1 },
  };
  const rows = family === 'systemSmall' ? 1 : family === 'systemMedium' ? 3 : 7;
  const deals = props.deals.slice(0, rows);
  const left = props.total - deals.length;
  const more = left > 0 ? props.more.replace('{count}', String(left)) : '';

  const caption = (text: string) => (
    <Text modifiers={[font({ size: 11, weight: 'bold' }), foregroundStyle(white), opacity(0.85), lineLimit(1)]}>
      {text}
    </Text>
  );

  if (deals.length === 0) {
    return (
      <VStack
        alignment="leading"
        spacing={4}
        modifiers={[containerBackground(surface, 'widget'), widgetURL(props.url)]}
      >
        <HStack>
          {caption('When Sale?')}
          <Spacer />
        </HStack>
        <Spacer />
        <Text
          modifiers={[
            font({ size: family === 'systemSmall' ? 18 : 22, weight: 'heavy' }),
            foregroundStyle(white),
            lineLimit(2),
            minimumScaleFactor(0.8),
          ]}
        >
          {props.emptyTitle}
        </Text>
        <Text modifiers={[font({ size: 13, weight: 'medium' }), foregroundStyle(white), opacity(0.9), lineLimit(3)]}>
          {props.emptyBody}
        </Text>
      </VStack>
    );
  }

  if (family === 'systemSmall') {
    const deal = deals[0]!;
    return (
      <VStack alignment="leading" spacing={2} modifiers={[containerBackground(surface, 'widget'), widgetURL(deal.url)]}>
        <HStack>
          {caption(deal.qualifier ? `${deal.shop} · ${deal.qualifier}` : deal.shop)}
          <Spacer />
        </HStack>
        <Spacer />
        <Text
          modifiers={[
            font({ size: deal.figure ? 38 : 22, weight: 'heavy' }),
            foregroundStyle(white),
            lineLimit(deal.figure ? 1 : 2),
            minimumScaleFactor(0.5),
          ]}
        >
          {deal.figure || deal.line}
        </Text>
        {deal.figure ? (
          <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(white), lineLimit(2)]}>
            {deal.line}
          </Text>
        ) : null}
        {deal.ends || more ? (
          <Text modifiers={[font({ size: 11, weight: 'medium' }), foregroundStyle(white), opacity(0.85), lineLimit(1)]}>
            {[deal.ends, more].filter(Boolean).join(' · ')}
          </Text>
        ) : null}
      </VStack>
    );
  }

  return (
    <VStack
      alignment="leading"
      spacing={family === 'systemMedium' ? 7 : 11}
      modifiers={[containerBackground(surface, 'widget'), widgetURL(props.url)]}
    >
      <HStack>
        {caption(props.heading)}
        <Spacer />
        {more ? caption(more) : null}
      </HStack>
      {deals.map((deal) => {
        const under = [deal.figure ? deal.line : '', deal.ends].filter(Boolean).join(' · ');
        return (
          <Link key={deal.id} destination={deal.url}>
            <HStack spacing={10} alignment="center">
              <VStack alignment="leading" spacing={1}>
                <Text modifiers={[font({ size: 15, weight: 'bold' }), foregroundStyle(white), lineLimit(1)]}>
                  {deal.shop}
                </Text>
                {under ? (
                  <Text
                    modifiers={[
                      font({ size: 12, weight: 'medium' }),
                      foregroundStyle(white),
                      opacity(0.9),
                      lineLimit(1),
                    ]}
                  >
                    {under}
                  </Text>
                ) : null}
              </VStack>
              <Spacer />
              <VStack alignment="trailing" spacing={0}>
                {deal.figure && deal.qualifier ? (
                  <Text
                    modifiers={[
                      font({ size: 10, weight: 'bold' }),
                      foregroundStyle(white),
                      opacity(0.85),
                      lineLimit(1),
                    ]}
                  >
                    {deal.qualifier}
                  </Text>
                ) : null}
                <Text
                  modifiers={[
                    font({ size: deal.figure ? 20 : 13, weight: 'heavy' }),
                    foregroundStyle(white),
                    lineLimit(1),
                    minimumScaleFactor(0.6),
                  ]}
                >
                  {deal.figure || deal.line}
                </Text>
              </VStack>
            </HStack>
          </Link>
        );
      })}
      <Spacer />
    </VStack>
  );
};

/**
 * What the widget shows before the app has been opened once. The app replaces
 * it, in the phone's language, the first time it runs.
 */
const BEFORE_FIRST_OPEN: DealsWidgetProps = {
  heading: 'Today’s best sales',
  deals: [],
  total: 0,
  more: '+{count} more',
  emptyTitle: 'See today’s sales',
  emptyBody: 'Open When Sale? and follow a few shops.',
  url: 'whensale://',
};

export default createWidget('DealsWidget', DealsWidget, BEFORE_FIRST_OPEN);
