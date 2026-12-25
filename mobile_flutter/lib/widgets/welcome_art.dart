library shonax_app.widgets;

import 'package:flutter/material.dart';

import '../theme.dart';

/// Emerald band with an orange ribbon sweeping across the top-left corner,
/// matching the SHONAX welcome-screen artwork.
class TopSwooshPainter extends CustomPainter {
  const TopSwooshPainter();

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;

    final emerald = Path()
      ..moveTo(0, 0)
      ..lineTo(w * 0.66, 0)
      ..cubicTo(w * 0.42, h * 0.22, w * 0.16, h * 0.62, 0, h)
      ..close();
    canvas.drawPath(emerald, Paint()..color = ShonaxColors.emerald);

    final ribbon = Paint()
      ..color = ShonaxColors.orange
      ..style = PaintingStyle.stroke
      ..strokeWidth = (h * 0.14).clamp(12.0, 36.0)
      ..strokeCap = StrokeCap.round;
    final path = Path()
      ..moveTo(w * 0.48, -h * 0.06)
      ..cubicTo(w * 0.22, h * 0.28, w * 0.10, h * 0.64, -w * 0.02, h * 1.04);
    canvas.drawPath(path, ribbon);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

/// A stylised city skyline with a bridge and layered emerald/orange waves,
/// anchoring the bottom of the SHONAX welcome screen.
class BottomScapePainter extends CustomPainter {
  const BottomScapePainter();

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;

    final land = Path()
      ..moveTo(0, h * 0.40)
      ..quadraticBezierTo(w * 0.5, h * 0.08, w, h * 0.38)
      ..lineTo(w, h)
      ..lineTo(0, h)
      ..close();
    canvas.drawPath(land, Paint()..color = const Color(0xFFE7EFE4));

    final buildings = Paint()..color = const Color(0xFF86B489);
    const skyline = <(double, double, double)>[
      (0.00, 0.58, 0.07),
      (0.07, 0.46, 0.06),
      (0.13, 0.62, 0.05),
      (0.19, 0.38, 0.06),
      (0.26, 0.54, 0.05),
      (0.31, 0.32, 0.04),
      (0.36, 0.50, 0.05),
      (0.42, 0.42, 0.05),
      (0.56, 0.46, 0.05),
      (0.62, 0.34, 0.04),
      (0.68, 0.52, 0.05),
      (0.74, 0.40, 0.06),
      (0.81, 0.56, 0.05),
      (0.87, 0.44, 0.06),
      (0.94, 0.58, 0.06),
    ];
    for (final b in skyline) {
      canvas.drawRect(
        Rect.fromLTWH(w * b.$1, h * b.$2, w * b.$3, h * (1 - b.$2)),
        buildings,
      );
    }

    // Bridge: deck, two pylons and suspension cables.
    final bridge = Paint()
      ..color = const Color(0xFF5E9C6B)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.2;
    canvas.drawLine(Offset(w * 0.42, h * 0.72), Offset(w * 0.72, h * 0.72), bridge);
    for (final x in <double>[0.50, 0.64]) {
      canvas.drawLine(Offset(w * x, h * 0.72), Offset(w * x, h * 0.28), bridge);
    }
    for (var i = 0; i <= 8; i++) {
      final t = i / 8;
      final x = w * (0.42 + 0.30 * t);
      final y = h * 0.72 - h * 0.44 * (1 - (2 * t - 1).abs());
      canvas.drawLine(Offset(x, y), Offset(x, h * 0.72), bridge);
    }

    final orangeWave = Path()
      ..moveTo(0, h * 0.88)
      ..quadraticBezierTo(w * 0.32, h * 0.74, w, h * 0.92)
      ..lineTo(w, h)
      ..lineTo(0, h)
      ..close();
    canvas.drawPath(orangeWave, Paint()..color = ShonaxColors.orange);

    final emeraldWave = Path()
      ..moveTo(0, h * 0.95)
      ..quadraticBezierTo(w * 0.45, h * 0.82, w, h * 0.97)
      ..lineTo(w, h)
      ..lineTo(0, h)
      ..close();
    canvas.drawPath(emeraldWave, Paint()..color = ShonaxColors.emerald);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
