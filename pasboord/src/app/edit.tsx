import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BarcodeView } from '@/barcode/BarcodeView';
import { barcodeLabels } from '@/barcode/labels';
import { readable } from '@/barcode/readable';
import { hasSpecialCharacters } from '@/barcode/scan';
import { checkTyped, exactLength, guessType } from '@/barcode/typed';
import type { Barcode, BarcodeType } from '@/barcode/types';
import { getDraft } from '@/cards/draft';
import type { Place } from '@/cards/place';
import { suggestColor } from '@/cards/suggestColor';
import { BottomBar } from '@/components/BottomBar';
import { Button } from '@/components/Button';
import { Field, Labelled } from '@/components/Field';
import { PhotoFields } from '@/components/PhotoFields';
import { PlaceField } from '@/components/PlaceField';
import { Txt } from '@/components/Txt';
import { feel } from '@/feel/haptics';
import { useScrollFeel } from '@/feel/useScrollFeel';
import { useStrings } from '@/i18n';
import { photos } from '@/photos/photos';
import { addCard, deleteCard, getState, updateCard } from '@/store/store';
import { barcodeColors, cardColors, useTheme, type CardColor } from '@/theme/colors';

const numeric = (type: BarcodeType) => type in exactLength || type === 'itf';

/** One form for a new card (scanned, typed or photos only) and for changing one. */
export default function Edit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const theme = useTheme();
  const t = useStrings();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const scrollFeel = useScrollFeel();

  const [card] = useState(() => getState().cards.find((c) => c.id === id));
  const [draft] = useState(() => (card ? null : getDraft()));
  const original: Barcode | null = card?.barcode ?? (draft?.kind === 'scanned' ? draft.barcode : null);

  const [name, setName] = useState(card?.name ?? '');
  const [note, setNote] = useState(card?.note ?? '');
  const [pickedColor, setPickedColor] = useState<CardColor | null>(card?.color ?? null);
  const [number, setNumber] = useState(original?.data ?? '');
  const [pickedType, setPickedType] = useState<BarcodeType | null>(original?.type ?? null);
  const [front, setFront] = useState(card?.front ?? null);
  const [back, setBack] = useState(card?.back ?? null);
  const [physical, setPhysical] = useState(card?.physical ?? draft?.kind === 'photos');
  const [place, setPlace] = useState<Place>({ home: card?.home ?? null, homeText: card?.homeText ?? '' });
  const [message, setMessage] = useState<string | null>(null);

  // A gentle confirmation of the scan. It has to wait: iOS doesn't vibrate while the camera is on.
  useEffect(() => {
    if (draft?.kind !== 'scanned') return;
    const timer = setTimeout(feel.success, 250);
    return () => clearTimeout(timer);
  }, [draft]);

  // Photos are stored as soon as they are taken. Clear the ones that did not end up on the card.
  const taken = useRef<string[]>([]);
  const keep = useRef<(string | null)[]>([card?.front ?? null, card?.back ?? null]);
  useEffect(() => () => taken.current.filter((n) => !keep.current.includes(n)).forEach(photos.remove), []);
  const track = (set: (n: string | null) => void) => (n: string | null) => {
    if (n) taken.current.push(n);
    set(n);
  };

  const color = pickedColor ?? suggestColor(name, getState().cards.map((c) => c.color));
  const special = original !== null && hasSpecialCharacters(original.data);
  // Scanned codes are shown as they are. Typing over them would only risk mistakes.
  const typing = draft?.kind === 'typed' || (card !== undefined && !special && card.barcode !== null);

  // People copy the spaces printed between the digits, but those are not part of the number.
  const digitsOnly = /^[\d\s]+$/.test(number) && (!pickedType || numeric(pickedType));
  const data = !typing ? number : digitsOnly ? number.replace(/\s/g, '') : number.trim();
  const type = pickedType ?? guessType(data);
  const barcode: Barcode | null = data ? { type, data } : null;
  const unchanged = original !== null && barcode?.type === original.type && barcode.data === original.data;
  const problem = barcode && !unchanged ? checkTyped(barcode) : null;
  const problemText = problem && (problem === 'length'
    ? t.problems.length(exactLength[type]!, data.length)
    : t.problems[problem]);

  const save = () => {
    if (!name.trim() && !front) return setMessage(t.needName);
    if (problemText) return setMessage(problemText);
    if (!barcode && (draft?.kind === 'typed' || card?.barcode)) return setMessage(t.needNumber);
    const input = { name: name.trim(), note: note.trim(), color, barcode, front, back, favourite: card?.favourite ?? false, physical, home: physical ? place.home : null, homeText: physical ? place.homeText.trim() : '' };
    try {
      if (card) updateCard(card.id, input);
      else addCard(input);
    } catch {
      return setMessage(t.saveFailed);
    }
    keep.current = [front, back];
    feel.tick();
    if (card) router.back();
    else router.dismissTo('/');
  };

  const remove = () =>
    Alert.alert(t.deleteTitle(card!.name || t.unnamed), t.deleteBody, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.delete,
        style: 'destructive',
        onPress: () => {
          router.dismissTo('/');
          deleteCard(card!.id);
        },
      },
    ]);

  const typeOrder = Object.keys(barcodeLabels) as BarcodeType[];

  // First for a new card. When changing a card, the name matters more often.
  const codeFields = (
    <>
      {typing ? (
        <>
          <Field
            label={t.number}
            value={number}
            onChangeText={(v) => { setNumber(v); setMessage(null); }}
            autoFocus={!card}
            autoCorrect={false}
            autoCapitalize="none"
            keyboardType="numbers-and-punctuation"
          />
          <Labelled label={t.kind}>
            <View style={styles.wrap} accessibilityRole="radiogroup">
              {typeOrder.map((option) => (
                <Button
                  key={option}
                  label={barcodeLabels[option]}
                  kind={option === type ? 'primary' : 'plain'}
                  selected={option === type}
                  onPress={() => { setPickedType(option); setMessage(null); feel.tick(); }}
                  style={styles.chip}
                />
              ))}
            </View>
          </Labelled>
        </>
      ) : null}

      {barcode ? (
        problemText ? (
          <Txt accessibilityLiveRegion="polite" style={{ color: theme.danger }}>{problemText}</Txt>
        ) : (
          <View style={styles.paper}>
            <BarcodeView
              barcode={barcode}
              maxWidth={width - 40}
              maxHeight={type === 'qr' || type === 'aztec' ? 170 : 80}
              label={t.preview}
            />
            <Txt numberOfLines={2} style={styles.digits}>{readable(barcode)}</Txt>
          </View>
        )
      ) : null}
      {draft?.kind === 'scanned' && draft.assumedLetters ? <Txt variant="small">{t.assumedLetters}</Txt> : null}
      {special ? <Txt variant="small">{t.specialCharacters}</Txt> : null}
    </>
  );

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView
        {...scrollFeel}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}
      >
        <Txt variant="display" accessibilityRole="header">{card ? t.editCard : t.newCard}</Txt>

        {draft?.kind === 'typed' ? codeFields : null}
        <PhotoFields front={front} back={back} onFront={track(setFront)} onBack={track(setBack)} />
        {draft?.kind === 'scanned' ? codeFields : null}

        <Field
          label={t.name}
          hint={front ? t.optional : undefined}
          value={name}
          onChangeText={(v) => { setName(v); setMessage(null); }}
          placeholder={t.namePlaceholder}
          autoCorrect={false}
          returnKeyType="done"
        />

        {/* With a photo the colour is never seen. */}
        {front ? null : (
          <Labelled label={t.color}>
            <View style={styles.wrap} accessibilityRole="radiogroup">
              {(Object.keys(cardColors) as CardColor[]).map((option) => (
                <Pressable
                  key={option}
                  accessibilityRole="radio"
                  accessibilityLabel={t.colors[option]}
                  accessibilityState={{ selected: option === color }}
                  onPress={() => { setPickedColor(option); feel.tick(); }}
                  style={[styles.swatch, { borderColor: option === color ? theme.text : 'transparent' }]}
                >
                  <LinearGradient
                    colors={[cardColors[option].fill, cardColors[option].fade]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[styles.swatchFill, { borderColor: theme.cardEdge }]}
                  />
                </Pressable>
              ))}
            </View>
          </Labelled>
        )}

        <Labelled label={t.need}>
          <View style={styles.wrap} accessibilityRole="radiogroup">
            {[false, true].map((option) => (
              <Button
                key={String(option)}
                label={option ? t.physical : t.digital}
                kind={option === physical ? 'primary' : 'plain'}
                selected={option === physical}
                onPress={() => { setPhysical(option); feel.tick(); }}
              />
            ))}
          </View>
        </Labelled>
        {physical ? <PlaceField value={place} onChange={setPlace} /> : null}

        <Field label={t.note} hint={t.optional} value={note} onChangeText={setNote} returnKeyType="done" />

        {card ? codeFields : null}

        {card ? <Button kind="danger" label={t.deleteCard} onPress={remove} style={{ marginTop: 12 }} /> : null}
      </ScrollView>

      {message ? <Txt accessibilityLiveRegion="assertive" style={[styles.message, { color: theme.danger }]}>{message}</Txt> : null}
      <BottomBar>
        <Button label={t.cancel} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        <Button kind="primary" label={t.save} onPress={save} style={{ flex: 1 }} />
      </BottomBar>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingBottom: 32, gap: 22 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, paddingVertical: 6 },
  paper: { backgroundColor: barcodeColors.paper, borderRadius: 6, alignItems: 'center', paddingVertical: 14, overflow: 'hidden' },
  digits: { color: barcodeColors.ink, paddingTop: 6, paddingHorizontal: 12, textAlign: 'center' },
  swatch: { padding: 3, borderWidth: 2, borderRadius: 9 },
  swatchFill: { width: 56, height: 38, borderRadius: 5, borderWidth: StyleSheet.hairlineWidth },
  message: { paddingHorizontal: 20, paddingVertical: 10 },
});
