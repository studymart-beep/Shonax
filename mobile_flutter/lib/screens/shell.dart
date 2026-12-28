library shonax_app.screens;

import 'package:flutter/material.dart';

import '../theme.dart';
import 'dashboard_screen.dart';
import 'links_screen.dart';
import 'more_screens.dart';
import 'payments_screen.dart';

class AppShell extends StatefulWidget {
  const AppShell({super.key, this.initialTab = 0});

  final int initialTab;

  @override
  State<AppShell> createState() => _AppShellState();
}

class _AppShellState extends State<AppShell> {
  late int _index = widget.initialTab.clamp(0, 3);

  static const _titles = <String>[
    'Dashboard',
    'Payment Links',
    'Payments',
    'More',
  ];

  static const _destinations = <(IconData, IconData, String)>[
    (Icons.space_dashboard_outlined, Icons.space_dashboard_rounded, 'Dashboard'),
    (Icons.link_off_outlined, Icons.link_rounded, 'Links'),
    (Icons.receipt_long_outlined, Icons.receipt_long_rounded, 'Payments'),
    (Icons.more_horiz_outlined, Icons.more_horiz_rounded, 'More'),
  ];

  late final List<Widget> _tabs = [
    DashboardScreen(),
    LinksScreen(),
    PaymentsScreen(),
    MoreScreen(),
  ];

  Future<void> _confirmExit(BuildContext context) async {
    final navigator = Navigator.of(context);
    final leave = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Leave SHONAX?'),
        content: const Text('Are you sure you want to close the app?'),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Stay'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: const Text('Leave'),
          ),
        ],
      ),
    );
    if (leave == true && mounted) {
      navigator.maybePop();
    }
  }

  @override
  Widget build(BuildContext context) {
    return PopScope<Object?>(
      canPop: false,
      onPopInvokedWithResult: (didPop, result) {
        if (didPop) return;
        if (_index != 0) {
          setState(() => _index = 0);
          return;
        }
        _confirmExit(context);
      },
      child: Scaffold(
        appBar: AppBar(
          title: Text(_titles[_index]),
          actions: [
            if (_index == 3)
              IconButton(
                tooltip: 'Notifications',
                icon: const Icon(Icons.notifications_none_rounded),
                onPressed: () =>
                    Navigator.of(context).pushNamed('/settings/notifications'),
              ),
          ],
        ),
        body: SafeArea(
          top: false,
          child: IndexedStack(index: _index, children: _tabs),
        ),
        bottomNavigationBar: Container(
          decoration: const BoxDecoration(
            color: ShonaxColors.emerald,
            border: Border(top: BorderSide(color: ShonaxColors.orange, width: 3)),
          ),
          child: SafeArea(
            top: false,
            child: Row(
              children: [
                for (var i = 0; i < _destinations.length; i++)
                  Expanded(
                    child: _BottomNavItem(
                      icon: _destinations[i].$1,
                      selectedIcon: _destinations[i].$2,
                      label: _destinations[i].$3,
                      selected: _index == i,
                      onTap: () => setState(() => _index = i),
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _BottomNavItem extends StatelessWidget {
  const _BottomNavItem({
    required this.icon,
    required this.selectedIcon,
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final IconData icon;
  final IconData selectedIcon;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final color = selected ? Colors.white : const Color(0xCCFFFFFF);
    return Semantics(
      button: true,
      selected: selected,
      label: label,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 8),
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
            decoration: BoxDecoration(
              color: selected ? const Color(0xFF1C6B4F) : Colors.transparent,
              borderRadius: BorderRadius.circular(999),
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(selected ? selectedIcon : icon, size: 22, color: color),
                const SizedBox(height: 2),
                Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 11.5,
                    fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
                    color: color,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
