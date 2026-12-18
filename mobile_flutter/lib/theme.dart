import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';

/// Approved SHONAX brand palette. Light mode is the application default.
abstract final class ShonaxColors {
  static const emerald = Color(0xFF103D32);
  static const emeraldStrong = Color(0xFF0B2C24);
  static const emeraldSoft = Color(0xFFE7EFEA);
  static const orange = Color(0xFFF47735);
  static const orangeStrong = Color(0xFFD96124);
  static const orangeSoft = Color(0xFFFDEADE);
  static const ivory = Color(0xFFF8F7F2);
  static const charcoal = Color(0xFF202824);
  static const line = Color(0xFFE4E0D5);
  static const mist = Color(0xFFE9EEEB);
  static const gold = Color(0xFFC9A54B);
  static const success = Color(0xFF1D7A54);
  static const warning = Color(0xFFB26A00);
  static const danger = Color(0xFFB23A3A);
}

class AppTheme {
  const AppTheme._();

  static ThemeData light() {
    const colorScheme = ColorScheme(
      brightness: Brightness.light,
      primary: ShonaxColors.emerald,
      onPrimary: Colors.white,
      primaryContainer: ShonaxColors.emeraldSoft,
      onPrimaryContainer: ShonaxColors.emeraldStrong,
      secondary: ShonaxColors.orange,
      onSecondary: Colors.white,
      secondaryContainer: ShonaxColors.orangeSoft,
      onSecondaryContainer: ShonaxColors.orangeStrong,
      surface: Colors.white,
      onSurface: ShonaxColors.charcoal,
      error: ShonaxColors.danger,
      onError: Colors.white,
    );

    final base = ThemeData(
      useMaterial3: true,
      colorScheme: colorScheme,
      scaffoldBackgroundColor: ShonaxColors.ivory,
      appBarTheme: const AppBarTheme(
        backgroundColor: ShonaxColors.ivory,
        surfaceTintColor: Colors.transparent,
        foregroundColor: ShonaxColors.emerald,
        elevation: 0,
        centerTitle: false,
        titleTextStyle: TextStyle(
          color: ShonaxColors.emerald,
          fontSize: 20,
          fontWeight: FontWeight.w700,
          letterSpacing: -0.3,
        ),
      ),
      cardTheme: CardThemeData(
        color: Colors.white,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(20),
          side: const BorderSide(color: ShonaxColors.line, width: 1),
        ),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: ShonaxColors.emerald,
          foregroundColor: Colors.white,
          minimumSize: const Size.fromHeight(52),
          elevation: 0,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(14),
          ),
          textStyle: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: ShonaxColors.emerald,
          minimumSize: const Size.fromHeight(52),
          side: const BorderSide(color: ShonaxColors.emerald, width: 1.4),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(14),
          ),
          textStyle: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: ShonaxColors.emerald,
          textStyle: const TextStyle(fontWeight: FontWeight.w600),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: Colors.white,
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: ShonaxColors.line),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: ShonaxColors.line),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: ShonaxColors.emerald, width: 1.5),
        ),
        errorBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: ShonaxColors.danger),
        ),
        hintStyle: const TextStyle(color: Color(0xFF7A857E), fontSize: 14),
      ),
      dividerTheme: const DividerThemeData(
        color: ShonaxColors.line,
        space: 1,
        thickness: 1,
      ),
      snackBarTheme: SnackBarThemeData(
        behavior: SnackBarBehavior.floating,
        backgroundColor: ShonaxColors.charcoal,
        contentTextStyle: const TextStyle(color: Colors.white, fontSize: 14),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
      pageTransitionsTheme: PageTransitionsTheme(
        builders: {
          TargetPlatform.android: FadeForwardsPageTransitionsBuilder(),
          TargetPlatform.iOS: CupertinoPageTransitionsBuilder(),
        },
      ),
    );

    return base.copyWith(
      textTheme: base.textTheme.apply(
        bodyColor: ShonaxColors.charcoal,
        displayColor: ShonaxColors.emerald,
      ),
    );
  }
}
