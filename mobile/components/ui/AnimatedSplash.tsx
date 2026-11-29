import React, { useEffect, useRef } from "react";
import {
  Text,
  StyleSheet,
  Animated,
  StatusBar,
  Easing,
  ActivityIndicator,
  useWindowDimensions,
} from "react-native";

interface AnimatedSplashProps {
  onFinish: () => void;
  fontsLoaded: boolean;
}

export default function AnimatedSplash({ onFinish, fontsLoaded }: AnimatedSplashProps) {
  const { width } = useWindowDimensions();
  const logoScale = useRef(new Animated.Value(0.75)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const containerFade = useRef(new Animated.Value(1)).current;
  const finishedRef = useRef(false);

  const finishOnce = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onFinish();
  };

  useEffect(() => {
    const safety = setTimeout(finishOnce, 3500);
    return () => clearTimeout(safety);
  }, []);

  useEffect(() => {
    if (!fontsLoaded) return;

    Animated.parallel([
      Animated.timing(logoOpacity, {
        toValue: 1,
        duration: 500,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(logoScale, {
        toValue: 1.0,
        duration: 500,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(() => {
      Animated.timing(logoScale, {
        toValue: 1.05,
        duration: 800,
        easing: Easing.linear,
        useNativeDriver: true,
      }).start(() => {
        Animated.parallel([
          Animated.timing(logoScale, {
            toValue: 2.4,
            duration: 280,
            easing: Easing.in(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(logoOpacity, {
            toValue: 0,
            duration: 240,
            easing: Easing.in(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(containerFade, {
            toValue: 0,
            duration: 280,
            easing: Easing.in(Easing.quad),
            useNativeDriver: true,
          }),
        ]).start(() => {
          finishOnce();
        });
      });
    });
  }, [fontsLoaded]);

  const fontSize = Math.round(Math.min(Math.max((width / 390) * 58, 44), 72));

  return (
    <Animated.View
      style={[
        styles.root,
        {
          opacity: containerFade,
        },
      ]}
    >
      <StatusBar barStyle="light-content" />

      {fontsLoaded ? (
        <Animated.View
          style={{
            opacity: logoOpacity,
            transform: [{ scale: logoScale }],
          }}
        >
          <Text style={[styles.wordmark, { fontSize }]}>
            spot<Text style={styles.wordmarkMe}>ME</Text>
          </Text>
        </Animated.View>
      ) : (
        <ActivityIndicator size="small" color="#2596BE" />
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    width: "100%",
    height: "100%",
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#000000",
  },
  wordmark: {
    fontFamily: "Outfit_900Black",
    color: "#FFFFFF",
    letterSpacing: -2,
    textAlign: "center",
    includeFontPadding: false,
  },
  wordmarkMe: {
    color: "#F7CB16",
  },
});
