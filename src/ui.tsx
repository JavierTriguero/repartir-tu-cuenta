/** Tema (claro/oscuro), estilos y piezas de interfaz compartidas. */
import { createContext, type ReactNode, useContext } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Reveal, SlideSeg, Tap } from './anim';
import { F, type Palette } from './theme';

/* ---------- Tema ---------- */

export type ThemePref = 'system' | 'light' | 'dark';
export const PREFS: { key: ThemePref; glyph: string; label: string }[] = [
  { key: 'system', glyph: '◐', label: 'Tema automático, como el sistema' },
  { key: 'light', glyph: '☀', label: 'Tema claro' },
  { key: 'dark', glyph: '☾', label: 'Tema oscuro' },
];

export type Theme = { C: Palette; s: Styles; dark: boolean; pref: ThemePref; choosePref: (p: ThemePref) => void };
export const ThemeCtx = createContext<Theme | null>(null);
export const useT = () => useContext(ThemeCtx)!;

/* ---------- Piezas ---------- */

/** Tarjeta de sección que aparece al hacer scroll. */
export function Section({ title, subtitle, right, children, delay = 0 }: { title: string; subtitle?: string; right?: ReactNode; children: ReactNode; delay?: number }) {
  const { s } = useT();
  return (
    <Reveal style={s.card} delay={120 + delay}>
      <View style={s.cardHead}>
        <View style={{ flex: 1 }}>
          <Text style={s.h2} accessibilityRole="header">
            {title}
          </Text>
          {subtitle ? <Text style={s.sub}>{subtitle}</Text> : null}
        </View>
        {right}
      </View>
      {children}
    </Reveal>
  );
}

export function Avatar({ name, color, size = 36 }: { name: string; color: string; size?: number }) {
  const { s } = useT();
  const initial = (name.trim()[0] ?? '?').toUpperCase();
  return (
    <View style={[s.avatar, { backgroundColor: color, width: size, height: size, borderRadius: size / 2 }]}>
      <Text style={[s.avatarTxt, { fontSize: Math.round(size * 0.42) }]}>{initial}</Text>
    </View>
  );
}

export function Btn(p: { label: string; onPress: () => void; disabled?: boolean; kind?: 'primary' | 'soft' | 'dark' | 'ghost'; grow?: boolean; big?: boolean }) {
  const { C, s } = useT();
  const kind = p.kind ?? 'dark';
  return (
    <Tap
      onPress={p.onPress}
      disabled={p.disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!p.disabled }}
      style={[
        s.btn,
        p.big && { minHeight: 52 },
        kind === 'primary' && { backgroundColor: C.cta },
        kind === 'soft' && { backgroundColor: C.soft },
        kind === 'dark' && { backgroundColor: C.solid },
        kind === 'ghost' && { backgroundColor: 'transparent' },
        p.grow && { flex: 1 },
        p.disabled && { opacity: 0.45 },
      ]}
    >
      <Text style={[s.btnTxt, (kind === 'soft' || kind === 'ghost') && { color: C.softTxt }, kind === 'dark' && { color: C.onSolid }]}>{p.label}</Text>
    </Tap>
  );
}

/** Botón redondo de la cabecera (sobre el granate). */
export function IconBtn({ glyph, label, onPress, disabled }: { glyph: string; label: string; onPress: () => void; disabled?: boolean }) {
  const { s } = useT();
  return (
    <Tap onPress={onPress} disabled={disabled} scaleTo={0.85} accessibilityRole="button" accessibilityLabel={label} style={[s.iconBtn, disabled && { opacity: 0.35 }]}>
      <Text style={s.iconBtnTxt}>{glyph}</Text>
    </Tap>
  );
}

/** Botón con texto de la cabecera (sobre el granate). */
export function HeaderBtn({ label, onPress, a11y }: { label: string; onPress: () => void; a11y?: string }) {
  const { s } = useT();
  return (
    <Tap onPress={onPress} scaleTo={0.92} accessibilityRole="button" accessibilityLabel={a11y ?? label} style={s.headerBtn}>
      <Text style={s.headerBtnTxt}>{label}</Text>
    </Tap>
  );
}

export function Chip({ label, on, onPress, color }: { label: string; on: boolean; onPress: () => void; color?: string }) {
  const { C, s } = useT();
  return (
    <Tap
      onPress={onPress}
      scaleTo={0.9}
      style={[s.chip, on && { backgroundColor: color ?? C.solid, borderColor: color ?? C.solid }]}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
    >
      <Text style={[s.chipTxt, on && { color: color ? '#fff' : C.onSolid, fontWeight: '600' }]}>{label}</Text>
    </Tap>
  );
}

export function IconX({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  const { s } = useT();
  return (
    <Tap onPress={onPress} disabled={disabled} scaleTo={0.8} style={[s.x, disabled && { opacity: 0.25 }]} accessibilityRole="button" accessibilityLabel={label}>
      <Text style={s.xTxt}>×</Text>
    </Tap>
  );
}

/** Control segmentado con indicador deslizante. */
export function Seg<K extends string | number>({ options, value, onChange }: { options: { key: K; label: string }[]; value: K | null; onChange: (k: K) => void }) {
  const { C, s } = useT();
  const index = options.findIndex((o) => o.key === value);
  return (
    <SlideSeg count={options.length} index={index} pad={4} style={s.seg} thumbStyle={s.segThumb}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable key={String(o.key)} style={s.segBtn} onPress={() => onChange(o.key)} accessibilityRole="button" accessibilityState={{ selected: on }}>
            <Text style={[s.segTxt, on && { color: C.ink }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </SlideSeg>
  );
}

/** Selector de tema: automático / claro / oscuro, los tres a la vista. */
export function ThemeSwitch() {
  const { s, pref, choosePref } = useT();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Tema de la app">
      <SlideSeg count={PREFS.length} index={PREFS.findIndex((p) => p.key === pref)} pad={3} gap={2} style={s.themeSwitch} thumbStyle={s.themeThumb}>
        {PREFS.map((p) => {
          const on = pref === p.key;
          return (
            <Tap
              key={p.key}
              scaleTo={0.85}
              onPress={() => choosePref(p.key)}
              accessibilityRole="radio"
              accessibilityLabel={p.label}
              accessibilityState={{ checked: on }}
              style={s.themeOpt}
            >
              <Text style={[s.themeGlyph, on && s.themeGlyphOn]}>{p.glyph}</Text>
            </Tap>
          );
        })}
      </SlideSeg>
    </View>
  );
}

/** Aviso de color (ok / advertencia / error). */
export function Banner({ kind, children }: { kind: 'ok' | 'warn' | 'err'; children: ReactNode }) {
  const { C, s } = useT();
  const bg = kind === 'ok' ? C.okSoft : kind === 'warn' ? C.warnBg : C.errBg;
  const fg = kind === 'ok' ? C.ok : kind === 'warn' ? C.warnTxt : C.errTxt;
  return (
    <View style={[s.banner, { backgroundColor: bg }]}>
      <Text style={[s.bannerTxt, { color: fg }]}>{children}</Text>
    </View>
  );
}

/* ---------- Estilos ---------- */

export function makeStyles(C: Palette) {
  return StyleSheet.create({
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    grow: { flex: 1, flexBasis: 0 },

    // Cabecera compacta
    header: { backgroundColor: C.wine, paddingHorizontal: 16, paddingBottom: 16, borderBottomLeftRadius: 24, borderBottomRightRadius: 24 },
    headerRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    headerTitle: { flex: 1, minWidth: 0, color: '#fff', fontSize: 21, fontWeight: '800', letterSpacing: -0.3, padding: 0, minHeight: 44 },
    headerSub: { flex: 1, color: C.blush, fontSize: 13, lineHeight: 18 },
    headerBtn: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center' },
    headerBtnTxt: { color: '#6a1a33', fontSize: 15, fontWeight: '700' },
    iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#ffffff24', alignItems: 'center', justifyContent: 'center' },
    iconBtnTxt: { color: '#fff', fontSize: 20, fontWeight: '700', lineHeight: 22 },
    themeSwitch: { flexDirection: 'row', backgroundColor: '#ffffff1f', borderRadius: 24, padding: 3, gap: 2 },
    themeOpt: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
    themeThumb: { backgroundColor: '#ffffff', borderRadius: 20 },
    themeGlyph: { color: '#ffffffcc', fontSize: 16, lineHeight: 18 },
    themeGlyphOn: { color: '#6a1a33' },

    // Tarjetas
    body: { paddingHorizontal: 16, paddingTop: 14, gap: 12 },
    card: { backgroundColor: C.card, borderRadius: 20, padding: 16, boxShadow: C.shadow },
    cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
    h1: { fontSize: 26, fontWeight: '800', color: C.ink, letterSpacing: -0.4 },
    h2: { fontSize: 18, fontWeight: '700', color: C.ink, letterSpacing: -0.2 },
    sub: { fontSize: 13, color: C.mute, marginTop: 2 },
    hint: { fontSize: 14, color: C.mute, lineHeight: 20 },
    label: { fontSize: 14, fontWeight: '600', color: C.mute, marginBottom: 6 },
    input: { minWidth: 0, minHeight: 48, paddingHorizontal: 14, borderRadius: 14, backgroundColor: C.soft, fontSize: 16, color: C.ink },

    // Personas
    personRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 4, paddingLeft: 8, borderRadius: 16, marginBottom: 6, backgroundColor: C.soft },
    personRowOn: { backgroundColor: C.coralSoft },
    personInput: { flex: 1, minWidth: 0, minHeight: 44, fontSize: 16, fontWeight: '600', color: C.ink, padding: 0 },
    avatar: { alignItems: 'center', justifyContent: 'center' },
    avatarTxt: { color: '#fff', fontWeight: '800' },
    payBtn: { minHeight: 44, paddingHorizontal: 14, borderRadius: 22, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.card, justifyContent: 'center' },
    payBtnOn: { backgroundColor: C.cta, borderColor: C.cta },
    payTxt: { fontSize: 14, fontWeight: '700', color: C.mute },
    addRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
    addBtn: { width: 48, height: 48, borderRadius: 14, backgroundColor: C.solid, alignItems: 'center', justifyContent: 'center' },
    addBtnTxt: { color: C.onSolid, fontSize: 22, fontWeight: '700' },
    x: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
    xTxt: { fontSize: 24, color: C.mute, lineHeight: 26 },

    // Segmentado
    seg: { flexDirection: 'row', backgroundColor: C.soft, borderRadius: 14, padding: 4 },
    segBtn: { flex: 1, minHeight: 44, paddingHorizontal: 8, borderRadius: 11, justifyContent: 'center', alignItems: 'center' },
    segThumb: { backgroundColor: C.card, borderRadius: 11, boxShadow: '0px 1px 4px rgba(0,0,0,0.12)' },
    segTxt: { fontSize: 14, fontWeight: '600', color: C.mute, textAlign: 'center' },

    // Platos (por plato)
    item: { backgroundColor: C.paper, borderWidth: 1, borderColor: C.line, borderRadius: 16, padding: 12, marginBottom: 10 },
    itemTop: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
    itemName: { flex: 1, minWidth: 0, minHeight: 44, fontSize: 16, fontWeight: '600', color: C.ink, padding: 0 },
    priceWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.soft, borderRadius: 12, paddingRight: 10 },
    price: { width: 76, minHeight: 44, textAlign: 'right', fontSize: 16, fontWeight: '700', color: C.ink, paddingHorizontal: 8, flexGrow: 1 },
    euro: { fontSize: 15, color: C.mute, fontWeight: '600' },
    big: { fontSize: 30, fontWeight: '800', minHeight: 60 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    chip: { minHeight: 44, paddingHorizontal: 14, borderRadius: 22, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.card, justifyContent: 'center' },
    chipTxt: { fontSize: 14, color: C.ink },
    each: { fontSize: 12, color: C.mute, marginTop: 8 },
    addItem: { minHeight: 52, borderRadius: 16, borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.cta, alignItems: 'center', justifyContent: 'center' },
    addItemTxt: { color: C.coralDark, fontWeight: '700', fontSize: 15 },

    // Platos (por persona)
    pickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginBottom: 8 },
    pick: { width: 76, alignItems: 'center', gap: 4, paddingVertical: 6, borderRadius: 16 },
    pickName: { fontSize: 13, color: C.ink },
    pickTotal: { fontSize: 12, color: C.mute },
    checkRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.line },
    checkBox: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
    checkMark: { color: '#fff', fontSize: 15, fontWeight: '900', lineHeight: 17 },
    checkName: { fontSize: 15, fontWeight: '600', color: C.ink },
    checkSub: { fontSize: 12, color: C.mute, marginTop: 1 },
    checkAmt: { fontSize: 15, fontWeight: '700' },

    // Partes iguales
    stepRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14 },
    stepBtn: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
    stepBtnTxt: { fontSize: 24, fontWeight: '700', lineHeight: 26 },
    stepNum: { width: 44, textAlign: 'center', fontSize: 28, fontWeight: '800', color: C.ink },

    // Propina (una fila)
    tipRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },

    // Avisos
    banner: { borderRadius: 12, padding: 12, marginTop: 10 },
    bannerTxt: { fontSize: 13, lineHeight: 18, fontWeight: '600' },

    // Pantallas de inicio / ticket
    startHero: { backgroundColor: C.wine, paddingHorizontal: 20, paddingBottom: 28, borderBottomLeftRadius: 26, borderBottomRightRadius: 26 },
    startKicker: { color: C.blush, fontSize: 14, fontWeight: '700' },
    startTitle: { color: '#fff', fontSize: 28, fontWeight: '800', letterSpacing: -0.5, marginTop: 6 },
    startLead: { color: C.blush, fontSize: 15, lineHeight: 21, marginTop: 6 },
    mainAction: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 84, padding: 16, borderRadius: 20, backgroundColor: C.cta },
    mainActionIcon: { width: 48, height: 48, borderRadius: 14, backgroundColor: '#ffffff2e', alignItems: 'center', justifyContent: 'center' },
    mainActionTitle: { color: '#fff', fontSize: 17, fontWeight: '800' },
    mainActionSub: { color: '#ffe3dc', fontSize: 13, lineHeight: 18, marginTop: 2 },
    tile: { flex: 1, minHeight: 96, padding: 14, borderRadius: 20, backgroundColor: C.card, gap: 8, boxShadow: C.shadow },
    tileGlyph: { fontSize: 24 },
    tileTxt: { fontSize: 15, fontWeight: '700', color: C.ink },
    groupLabel: { fontSize: 12, fontWeight: '700', color: C.mute, textTransform: 'uppercase', letterSpacing: 1, marginTop: 8, marginLeft: 4 },
    listBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 56, paddingHorizontal: 16, borderRadius: 16, backgroundColor: C.card },
    listBtnTxt: { fontSize: 15, fontWeight: '600', color: C.ink },
    chev: { fontSize: 22, color: C.mute },
    topRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16 },
    backBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
    backTxt: { fontSize: 22, color: C.ink, lineHeight: 24 },
    steps: { backgroundColor: C.card, borderRadius: 16, padding: 14, gap: 4 },
    stepTxt: { fontSize: 14, lineHeight: 21, color: C.ink },
    pasteBox: { height: 240, backgroundColor: C.card, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, padding: 12, fontSize: 13, lineHeight: 19, color: C.ink, fontFamily: F.mono },
    reviewRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, borderTopWidth: 1, borderTopColor: C.line },
    reviewName: { flex: 1, fontSize: 15, color: C.ink },
    reviewPrice: { fontSize: 15, fontWeight: '700', color: C.ink },
    sumRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderTopWidth: 1.5, borderStyle: 'dashed', borderTopColor: C.dash },
    sumTxt: { fontSize: 16, fontWeight: '800', color: C.ink },
    thumb: { width: 44, height: 58, borderRadius: 8, backgroundColor: '#fff' },
    footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, backgroundColor: C.bg },

    // Hoja inferior
    sheet: {
      backgroundColor: C.card,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      paddingHorizontal: 16,
      paddingTop: 4,
      boxShadow: '0px -6px 28px rgba(58, 13, 27, 0.16)',
    },
    handleHit: { height: 28, alignItems: 'center', justifyContent: 'center' },
    handle: { width: 40, height: 5, borderRadius: 3, backgroundColor: C.dash },
    sheetHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 10 },
    sheetLead: { flex: 1, fontSize: 15, color: C.mute },
    sheetOwed: { fontSize: 22, fontWeight: '800', color: C.ink },
    debtor: { width: 108, backgroundColor: C.soft, borderRadius: 16, padding: 10, alignItems: 'center', gap: 4 },
    debtorName: { fontSize: 13, color: C.mute },
    debtorAmt: { fontSize: 17, fontWeight: '800', color: C.ink },
    detailRow: { flexDirection: 'row', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: C.line },
    detailTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
    detailName: { fontSize: 16, fontWeight: '700', color: C.ink, flexShrink: 1 },
    detailAmt: { fontSize: 17, fontWeight: '800', color: C.ink },
    detailTxt: { fontSize: 13, lineHeight: 18, color: C.mute, marginTop: 2 },
    sheetBtns: { flexDirection: 'row', gap: 8, marginTop: 12 },

    // Pantalla de cobro (se enseña al camarero)
    payRowBig: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 84, padding: 14, borderRadius: 20, backgroundColor: C.card, boxShadow: C.shadow },
    payRowDone: { backgroundColor: C.okSoft },
    payNameBig: { fontSize: 22, fontWeight: '800', color: C.ink },
    payAmtBig: { fontSize: 34, fontWeight: '800', color: C.ink, letterSpacing: -0.5 },
    payDoneTxt: { textDecorationLine: 'line-through', opacity: 0.55 },
    paySub: { fontSize: 13, color: C.mute, marginTop: 2 },

    btn: { minHeight: 48, paddingHorizontal: 18, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    btnTxt: { fontSize: 15, fontWeight: '700', color: '#fff' },
  });
}
export type Styles = ReturnType<typeof makeStyles>;
