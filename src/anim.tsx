/**
 * Piezas animadas con la API Animated de React Native (sin dependencias extra).
 * Todo respeta «Reducir movimiento» del sistema.
 */
import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  Pressable,
  type PressableProps,
  type StyleProp,
  type TextStyle,
  View,
  type ViewStyle,
} from 'react-native';
import { eur } from './split';

/** El driver nativo no existe en web. */
const ND = Platform.OS !== 'web';

let reduceMotion = false;
AccessibilityInfo.isReduceMotionEnabled?.()
  .then((v) => (reduceMotion = v))
  .catch(() => {});
AccessibilityInfo.addEventListener?.('reduceMotionChanged', (v) => (reduceMotion = v));
export const isMotionReduced = () => reduceMotion;

/* ---------- Aparecer al hacer scroll ---------- */

/**
 * `bottom`: hasta qué punto del contenido del scroll ha llegado a verse la pantalla (px).
 * `offset`: posición vertical, dentro del scroll, del contenedor donde viven las secciones.
 */
const ScrollRevealCtx = createContext<{ bottom: number; offset: number }>({ bottom: Infinity, offset: 0 });
export const ScrollRevealProvider = ScrollRevealCtx.Provider;

/** true cuando la sección que lo contiene ya se ha mostrado (fuera de una sección, siempre true). */
const RevealedCtx = createContext(true);
export const useRevealed = () => useContext(RevealedCtx);

const mountedAt = Date.now();

/**
 * Sección que entra deslizándose y creciendo un poco cuando aparece en pantalla.
 * `delay` solo se aplica en la carga inicial, para escalonar las que ya se ven al abrir.
 */
export function Reveal({ children, style, delay = 0 }: { children: ReactNode; style?: StyleProp<ViewStyle>; delay?: number }) {
  const { bottom, offset } = useContext(ScrollRevealCtx);
  const [y, setY] = useState<number | null>(null);
  const [shown, setShown] = useState(reduceMotion);
  const v = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;

  useEffect(() => {
    if (shown || y === null || y + offset > bottom - 40) return;
    setShown(true);
    const initial = Date.now() - mountedAt < 1200;
    Animated.timing(v, {
      toValue: 1,
      duration: 560,
      delay: initial ? delay : 0,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: ND,
    }).start();
  }, [v, y, offset, bottom, shown, delay]);

  return (
    <Animated.View
      onLayout={(e) => setY(e.nativeEvent.layout.y)}
      style={[
        style,
        {
          opacity: v,
          transform: [
            { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) },
            { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) },
          ],
        },
      ]}
    >
      <RevealedCtx.Provider value={shown}>{children}</RevealedCtx.Provider>
    </Animated.View>
  );
}

/** Aparece con un fundido y un pequeño desplazamiento hacia arriba. */
export function FadeIn({ children, style, delay = 0, from = 14 }: { children: ReactNode; style?: StyleProp<ViewStyle>; delay?: number; from?: number }) {
  const v = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) return;
    Animated.timing(v, { toValue: 1, duration: 340, delay, easing: Easing.out(Easing.cubic), useNativeDriver: ND }).start();
  }, [v, delay]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Pressable que se hunde al pulsar y rebota al soltar. */
export function Tap({
  style,
  scaleTo = 0.95,
  onPressIn,
  onPressOut,
  ...rest
}: Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle>; scaleTo?: number }) {
  const v = useRef(new Animated.Value(1)).current;
  const go = (to: number) => {
    if (reduceMotion) return v.setValue(1);
    Animated.spring(v, { toValue: to, useNativeDriver: ND, speed: 50, bounciness: to === 1 ? 12 : 0 }).start();
  };
  return (
    <AnimatedPressable
      {...rest}
      style={[style, { transform: [{ scale: v }] }]}
      onPressIn={(e) => {
        go(scaleTo);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        go(1);
        onPressOut?.(e);
      }}
    />
  );
}

/** Importe en euros que cuenta hasta el valor nuevo; con `pop` hace un pequeño salto al cambiar. */
export function CountUp({ cents, style, pop, duration = 450 }: { cents: number; style?: StyleProp<TextStyle>; pop?: boolean; duration?: number }) {
  const [shown, setShown] = useState(cents);
  const current = useRef(cents);
  const scale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const from = current.current;
    if (from === cents) return;
    if (reduceMotion) {
      current.current = cents;
      setShown(cents);
      return;
    }
    if (pop) {
      Animated.sequence([
        Animated.timing(scale, { toValue: 1.06, duration: 110, easing: Easing.out(Easing.quad), useNativeDriver: ND }),
        Animated.spring(scale, { toValue: 1, useNativeDriver: ND, speed: 18, bounciness: 10 }),
      ]).start();
    }
    const start = Date.now();
    let id = 0;
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const val = Math.round(from + (cents - from) * eased);
      current.current = val;
      setShown(val);
      if (t < 1) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [cents, duration, pop, scale]);

  return <Animated.Text style={[style, pop && { transform: [{ scale }] }]}>{eur(shown)}</Animated.Text>;
}

/** Barra de progreso que crece hasta `pct` (0–100). */
export function Bar({
  pct,
  color,
  style,
  fillStyle,
  delay = 0,
}: {
  pct: number;
  color: string;
  style?: StyleProp<ViewStyle>;
  fillStyle?: StyleProp<ViewStyle>;
  /** Retraso solo para la primera vez que crece (para escalonar varias barras). */
  delay?: number;
}) {
  const v = useRef(new Animated.Value(0)).current;
  const revealed = useRevealed();
  const grown = useRef(false);
  useEffect(() => {
    if (!revealed) return; // espera a que su sección se vea
    const first = !grown.current;
    grown.current = true;
    Animated.timing(v, {
      toValue: pct,
      duration: reduceMotion ? 0 : first ? 700 : 450,
      delay: first && !reduceMotion ? 250 + delay : 0,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [v, pct, revealed, delay]);
  return (
    <View style={style}>
      <Animated.View style={[fillStyle, { backgroundColor: color, width: v.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }) }]} />
    </View>
  );
}

/**
 * Control segmentado con un indicador que se desliza hasta la opción elegida.
 * Las opciones (children) deben tener fondo transparente y repartirse el ancho a partes iguales.
 * `index` = -1 oculta el indicador.
 */
export function SlideSeg({
  count,
  index,
  pad,
  gap = 0,
  style,
  thumbStyle,
  children,
}: {
  count: number;
  index: number;
  pad: number;
  gap?: number;
  style?: StyleProp<ViewStyle>;
  thumbStyle?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const [w, setW] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const placed = useRef(false);
  const segW = w ? (w - pad * 2 - gap * (count - 1)) / count : 0;

  useEffect(() => {
    if (!segW || index < 0) return;
    const to = index * (segW + gap);
    if (!placed.current || reduceMotion) {
      x.setValue(to);
      placed.current = true;
      return;
    }
    Animated.spring(x, { toValue: to, useNativeDriver: ND, speed: 22, bounciness: 7 }).start();
  }, [x, index, segW, gap]);

  return (
    <View style={style} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {segW > 0 && index >= 0 && (
        <Animated.View
          pointerEvents="none"
          style={[thumbStyle, { position: 'absolute', top: pad, bottom: pad, left: pad, width: segW, transform: [{ translateX: x }] }]}
        />
      )}
      {children}
    </View>
  );
}
