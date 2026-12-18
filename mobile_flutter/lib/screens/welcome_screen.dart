library shonax_app.screens;

import 'package:flutter/material.dart';

import '../theme.dart';
import '../widgets/common.dart';

class WelcomeScreen extends StatelessWidget {
  const WelcomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: ShonaxColors.ivory,
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, constraints) {
            return SingleChildScrollView(
              child: ConstrainedBox(
                constraints: BoxConstraints(minHeight: constraints.maxHeight),
                child: ResponsiveContainer(
                  maxWidth: 520,
                  padding: const EdgeInsets.fromLTRB(24, 40, 24, 24),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.center,
                    children: [
                      const BrandMark(height: 78),
                      const SizedBox(height: 48),
                      const Text(
                        'Payments Made Simple.',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w700,
                          letterSpacing: 1.1,
                          color: ShonaxColors.orange,
                        ),
                      ),
                      const SizedBox(height: 12),
                      const Text(
                        'Welcome to SHONAX',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontSize: 30,
                          height: 1.15,
                          fontWeight: FontWeight.w800,
                          letterSpacing: -1,
                          color: ShonaxColors.emerald,
                        ),
                      ),
                      const SizedBox(height: 18),
                      const Text(
                        'Create payment links, receive payments securely and follow every transaction from one clear, dependable workspace built for Nigerian businesses.',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontSize: 15,
                          height: 1.7,
                          color: Color(0xFF5F6B64),
                        ),
                      ),
                      const SizedBox(height: 38),
                      ElevatedButton(
                        onPressed: () => Navigator.of(context).pushNamed('/login'),
                        child: const Text('Log In'),
                      ),
                      const SizedBox(height: 12),
                      OutlinedButton(
                        onPressed: () => Navigator.of(context).pushNamed('/signup'),
                        child: const Text('Create Account'),
                      ),
                      const SizedBox(height: 34),
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Icon(
                            Icons.lock_outline_rounded,
                            size: 17,
                            color: ShonaxColors.emerald,
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Text(
                              'Payments are completed on Paystack’s secure hosted checkout. SHONAX never collects or stores card details.',
                              style: const TextStyle(
                                fontSize: 12.5,
                                height: 1.55,
                                color: Color(0xFF67736C),
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 42),
                      const Text(
                        'Powered by Royce',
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
          },
        ),
      ),
    );
  }
}
