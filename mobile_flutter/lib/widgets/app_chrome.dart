library shonax_app.widgets;

import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../theme.dart';
import 'common.dart';

/// Clean, artwork-free frame for the login and registration screens.
/// Uses a simple scroll view with no fixed-height constraints so text fields
/// stay put when the keyboard opens or closes.
class AuthDecor extends StatelessWidget {
  const AuthDecor({super.key, required this.child, this.logoHeight = 104});

  final Widget child;
  final double logoHeight;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: ShonaxColors.ivory,
      resizeToAvoidBottomInset: true,
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(24, 24, 24, 28),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              BrandMark(height: logoHeight),
              const SizedBox(height: 28),
              child,
              const SizedBox(height: 22),
              const Text(
                'Powered by Royce',
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: Color(0xFF8A948E),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Header used on the signed-in screens: full SHONAX logo and notification
/// bell. The optional avatar is hidden on the dashboard.
class AppHeader extends StatefulWidget {
  const AppHeader({
    super.key,
    required this.displayName,
    this.unreadCount = 0,
    this.onNotifications,
    this.onProfile,
    this.onMenu,
    this.showProfile = true,
    this.showMenu = false,
  });

  final String displayName;
  final int unreadCount;
  final VoidCallback? onNotifications;
  final VoidCallback? onProfile;
  final VoidCallback? onMenu;
  final bool showProfile;
  final bool showMenu;

  @override
  State<AppHeader> createState() => _AppHeaderState();
}

class _AppHeaderState extends State<AppHeader> {
  String get _initials {
    final parts = widget.displayName.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
    if (parts.isEmpty) return 'SH';
    if (parts.length == 1) {
      return parts.first.substring(0, parts.first.length > 2 ? 2 : parts.first.length).toUpperCase();
    }
    return '${parts.first[0]}${parts.last[0]}'.toUpperCase();
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 10, 16, 6),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.center,
        children: [
          if (widget.showMenu)
            IconButton(
              tooltip: 'Menu',
              icon: const Icon(Icons.menu_rounded, color: ShonaxColors.emerald),
              onPressed: widget.onMenu,
            ),
          const BrandMark(height: 100),
          const Spacer(),
          Stack(
            children: [
              IconButton(
                tooltip: 'Notifications',
                icon: const Icon(Icons.notifications_none_rounded,
                    color: ShonaxColors.emerald, size: 26),
                onPressed: widget.onNotifications,
              ),
              if (widget.unreadCount > 0)
                Positioned(
                  right: 6,
                  top: 6,
                  child: Container(
                    padding: const EdgeInsets.all(4),
                    decoration: const BoxDecoration(
                      color: ShonaxColors.danger,
                      shape: BoxShape.circle,
                    ),
                    child: Text(
                      '${widget.unreadCount}',
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 9,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ),
            ],
          ),
          if (widget.showProfile) ...[
            const SizedBox(width: 4),
            InkWell(
              onTap: widget.onProfile,
              borderRadius: BorderRadius.circular(24),
              child: Row(
                children: [
                  CircleAvatar(
                    backgroundColor: ShonaxColors.emerald,
                    child: Text(
                      _initials,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                  const Icon(Icons.keyboard_arrow_down_rounded,
                      color: ShonaxColors.emerald),
                ],
              ),
            ),
          ] else
            const SizedBox(width: 6),
        ],
      ),
    );
  }
}

/// Emerald banner used on the Payment Links, payout and payment account
/// screens. `decorated` adds the orange brand curves from the payout
/// reference without changing the existing plain usages.
class FeatureBanner extends StatelessWidget {
  const FeatureBanner({
    super.key,
    required this.title,
    required this.subtitle,
    this.icon = Icons.link_rounded,
    this.decorated = false,
  });

  final String title;
  final String subtitle;
  final IconData icon;
  final bool decorated;

  @override
  Widget build(BuildContext context) {
    final content = Padding(
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 22),
      child: Row(
        children: [
          Icon(icon, color: Colors.white, size: 34),
          const SizedBox(width: 16),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 20,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  subtitle,
                  style: const TextStyle(color: Color(0xCCFFFFFF), fontSize: 13),
                ),
              ],
            ),
          ),
        ],
      ),
    );

    return Container(
      width: double.infinity,
      clipBehavior: decorated ? Clip.antiAlias : Clip.none,
      decoration: BoxDecoration(
        color: ShonaxColors.emerald,
        borderRadius: BorderRadius.circular(20),
      ),
      child: decorated
          ? Stack(
              children: [
                const Positioned.fill(
                  child: IgnorePointer(child: _BannerArtwork()),
                ),
                content,
              ],
            )
          : content,
    );
  }
}

class _BannerArtwork extends StatelessWidget {
  const _BannerArtwork();

  @override
  Widget build(BuildContext context) {
    return Stack(
      children: [
        Positioned(top: -48, right: -22, child: _ring(120, 18, 0.38)),
        Positioned(bottom: -60, right: 30, child: _ring(130, 16, 0.26)),
        Positioned(top: 18, right: -54, child: _ring(110, 12, 0.18)),
      ],
    );
  }

  Widget _ring(double size, double width, double opacity) => Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          border: Border.all(
            color: ShonaxColors.orange.withValues(alpha: opacity),
            width: width,
          ),
        ),
      );
}

/// Branded sub-page header matching the payout reference: emerald bar, white
/// circular back button and the SHONAX mark. Shared only by the two payout
/// screens so the rest of the application keeps its existing app bar.
class ShonaxPageHeader extends AppBar {
  ShonaxPageHeader({super.key, List<Widget>? actions})
      : super(
          automaticallyImplyLeading: false,
          toolbarHeight: 84,
          backgroundColor: ShonaxColors.emerald,
          surfaceTintColor: Colors.transparent,
          foregroundColor: Colors.white,
          elevation: 0,
          leadingWidth: 56,
          leading: const _HeaderBackButton(),
          title: const _HeaderLogo(),
          centerTitle: true,
          actions: [
            if (actions != null) ...actions else const SizedBox(width: 40),
            const SizedBox(width: 16),
          ],
          flexibleSpace: const IgnorePointer(child: _HeaderArtwork()),
        );
}

/// Light sub-page header used by the redesigned settings, reports and
/// password-reset screens: white circular back button on the left and the
/// SHONAX mark centred, matching the reference screens' top bar.
class SubPageHeader extends AppBar {
  SubPageHeader({super.key, List<Widget>? actions})
      : super(
          automaticallyImplyLeading: false,
          toolbarHeight: 72,
          backgroundColor: ShonaxColors.ivory,
          surfaceTintColor: Colors.transparent,
          foregroundColor: ShonaxColors.emerald,
          elevation: 0,
          leadingWidth: 56,
          leading: const _HeaderBackButton(),
          title: const _HeaderLogo(),
          centerTitle: true,
          actions: [
            if (actions != null) ...actions else const SizedBox(width: 40),
            const SizedBox(width: 16),
          ],
          flexibleSpace: const IgnorePointer(child: _HeaderArtwork()),
        );
}

class _HeaderBackButton extends StatelessWidget {
  const _HeaderBackButton();

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Material(
        color: Colors.white,
        shape: const CircleBorder(),
        child: InkWell(
          customBorder: const CircleBorder(),
          onTap: () => Navigator.of(context).maybePop(),
          child: const SizedBox(
            width: 40,
            height: 40,
            child: Icon(
              Icons.arrow_back_rounded,
              color: ShonaxColors.emerald,
              size: 20,
            ),
          ),
        ),
      ),
    );
  }
}

class _HeaderLogo extends StatelessWidget {
  const _HeaderLogo();

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
      decoration: BoxDecoration(
        color: ShonaxColors.ivory,
        borderRadius: BorderRadius.circular(12),
      ),
      child: const BrandMark(height: 38),
    );
  }
}

class _HeaderArtwork extends StatelessWidget {
  const _HeaderArtwork();

  @override
  Widget build(BuildContext context) {
    return ClipRect(
      child: Stack(
        children: [
          Positioned(top: -54, left: -30, child: _arc(130, 20, 0.55)),
          Positioned(top: -70, right: -26, child: _arc(150, 22, 0.85)),
          Positioned(top: 34, right: -58, child: _arc(120, 14, 0.35)),
        ],
      ),
    );
  }

  Widget _arc(double size, double width, double opacity) => Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          border: Border.all(
            color: ShonaxColors.orange.withValues(alpha: opacity),
            width: width,
          ),
        ),
      );
}

/// Visual-only Google button. It deliberately does not call any auth API and
/// is intentionally not tappable. Styled to match the emerald Create Account
/// button: full width, 52px tall, white surface with a subtle border.
class GoogleSignInPlaceholder extends StatelessWidget {
  const GoogleSignInPlaceholder({super.key, this.label = 'Continue with Google'});

  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      height: 52,
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: ShonaxColors.line, width: 1.4),
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          const GoogleGLogo(size: 22),
          const SizedBox(width: 12),
          Text(
            label,
            style: const TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w700,
              color: ShonaxColors.charcoal,
            ),
          ),
        ],
      ),
    );
  }
}

class GoogleGLogo extends StatelessWidget {
  const GoogleGLogo({super.key, this.size = 20});

  final double size;

  @override
  Widget build(BuildContext context) {
    return SizedBox(width: size, height: size, child: CustomPaint(painter: _GoogleGPainter()));
  }
}

class _GoogleGPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final center = Offset(size.width / 2, size.height / 2);
    final radius = size.width / 2 - 0.5;
    final stroke = size.width * 0.19;
    final rect = Rect.fromCircle(center: center, radius: radius);

    void arc(Color color, double start, double sweep) {
      canvas.drawArc(
        rect,
        start,
        sweep,
        false,
        Paint()
          ..color = color
          ..style = PaintingStyle.stroke
          ..strokeWidth = stroke
          ..strokeCap = StrokeCap.round,
      );
    }

    // Official Google G: red upper-left, yellow upper-right, green
    // lower-right, blue lower-left with the blue bar across the opening.
    // A small gap is left on the right instead of using a cleared layer so the
    // painter stays simple and renders reliably on all devices.
    arc(const Color(0xFFEA4335), math.pi, math.pi / 2);
    arc(const Color(0xFFFBBC05), 3 * math.pi / 2, math.pi / 2);
    arc(const Color(0xFF34A853), 0.20, math.pi / 2 - 0.20);
    arc(const Color(0xFF4285F4), math.pi / 2, math.pi / 2);

    canvas.drawLine(
      center,
      Offset(center.dx + radius, center.dy),
      Paint()
        ..color = const Color(0xFF4285F4)
        ..strokeWidth = stroke
        ..strokeCap = StrokeCap.butt,
    );
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
