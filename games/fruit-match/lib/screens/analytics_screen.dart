import 'package:flutter/material.dart';
import 'package:fl_chart/fl_chart.dart';
import 'package:share_plus/share_plus.dart';
import '../services/analytics_service.dart';

class AnalyticsScreen extends StatefulWidget {
  const AnalyticsScreen({super.key});

  @override
  State<AnalyticsScreen> createState() => _AnalyticsScreenState();
}

class _AnalyticsScreenState extends State<AnalyticsScreen>
    with SingleTickerProviderStateMixin {
  bool _isLoading = false;
  DashboardOverview? _overview;
  SessionStats? _sessionStats;
  InteractionBreakdown? _interactionBreakdown;
  String? _error;
  late TabController _tabController;

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 3, vsync: this);
    _loadData();
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  Future<void> _loadData() async {
    if (!mounted) return;
    
    setState(() {
      _isLoading = true;
      _error = null;
    });

    try {
      final overview = await AnalyticsService.getDashboardOverview();
      if (!mounted) return;
      
      final now = DateTime.now();
      final weekAgo = now.subtract(const Duration(days: 7));
      final sessionStats = await AnalyticsService.getSessionStats(
        from: weekAgo.toIso8601String().split('T')[0],
        to: now.toIso8601String().split('T')[0],
      );
      if (!mounted) return;
      
      final interactionBreakdown = await AnalyticsService.getInteractionBreakdown(
        from: weekAgo.toIso8601String().split('T')[0],
        to: now.toIso8601String().split('T')[0],
      );
      if (!mounted) return;

      setState(() {
        _overview = overview;
        _sessionStats = sessionStats;
        _interactionBreakdown = interactionBreakdown;
        _isLoading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = 'Failed to load analytics: $e';
        _isLoading = false;
      });
    }
  }

  Future<void> _exportData() async {
    if (!mounted) return;
    
    try {
      final now = DateTime.now();
      final weekAgo = now.subtract(const Duration(days: 7));
      final data = await AnalyticsService.exportAnalytics(
        from: weekAgo.toIso8601String().split('T')[0],
        to: now.toIso8601String().split('T')[0],
        format: 'json',
      );

      if (!mounted) return;

      if (data != null) {
        await Share.share(
          data,
          subject: 'Game Analytics Export',
        );
      } else {
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Failed to export data')),
        );
      }
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Export error: $e')),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!mounted) {
      return const SizedBox.shrink();
    }
    
    return Scaffold(
      appBar: AppBar(
        title: const Text('Game Analytics'),
        backgroundColor: const Color(0xFF2E5984),
        foregroundColor: Colors.white,
        bottom: TabBar(
          controller: _tabController,
          labelColor: Colors.white,
          unselectedLabelColor: Colors.white70,
          indicatorColor: Colors.white,
          tabs: const [
            Tab(icon: Icon(Icons.dashboard), text: 'Overview'),
            Tab(icon: Icon(Icons.bar_chart), text: 'Charts'),
            Tab(icon: Icon(Icons.analytics), text: 'Details'),
          ],
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.share),
            onPressed: mounted ? _exportData : null,
            tooltip: 'Export Analytics',
          ),
          IconButton(
            icon: const Icon(Icons.refresh),
            onPressed: mounted ? _loadData : null,
            tooltip: 'Refresh',
          ),
        ],
      ),
      body: _isLoading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
          ? Center(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Icon(Icons.error_outline, size: 64, color: Colors.red[300]),
                  const SizedBox(height: 16),
                  Text(
                    _error!,
                    style: TextStyle(fontSize: 16, color: Colors.red[700]),
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 16),
                  ElevatedButton(
                        onPressed: mounted ? _loadData : null,
                    child: const Text('Retry'),
                  ),
                ],
              ),
            )
              : TabBarView(
                  controller: _tabController,
                  children: [
                    _buildOverviewTab(),
                    _buildChartsTab(),
                    _buildDetailsTab(),
                  ],
                ),
    );
  }

  Widget _buildOverviewTab() {
    if (_overview == null) {
      return const Center(child: Text('No data available'));
    }

    return SingleChildScrollView(
              padding: const EdgeInsets.all(16.0),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _buildStatsCard(),
                  const SizedBox(height: 16),
                  _buildTopAssetsCard(),
                  const SizedBox(height: 16),
                  _buildActivityTimelineCard(),
                ],
      ),
    );
  }

  Widget _buildChartsTab() {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(16.0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (_sessionStats != null) ...[
            _buildSessionActivityChart(),
            const SizedBox(height: 16),
          ],
          if (_interactionBreakdown != null) ...[
            _buildInteractionBreakdownChart(),
            const SizedBox(height: 16),
          ],
          if (_overview != null) ...[
            _buildActivityChart(),
          ],
        ],
      ),
    );
  }

  Widget _buildDetailsTab() {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(16.0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (_sessionStats != null) ...[
            _buildSessionDetailsCard(),
            const SizedBox(height: 16),
          ],
          if (_interactionBreakdown != null) ...[
            _buildInteractionDetailsCard(),
          ],
        ],
      ),
    );
  }

  Widget _buildSessionActivityChart() {
    final hourlyActivity = _sessionStats?.hourlyActivity ?? [];
    if (hourlyActivity.isEmpty) {
      return Card(
        elevation: 4,
        child: Padding(
          padding: const EdgeInsets.all(16.0),
          child: Column(
            children: [
              const Text(
                'Session Activity',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
              ),
              const SizedBox(height: 16),
              const Text('No session data available'),
            ],
          ),
        ),
      );
    }

    final chartData = List.generate(24, (hour) {
      final activity = hourlyActivity.firstWhere(
        (a) => int.parse(a['hour']?.toString() ?? '0') == hour,
        orElse: () => {'sessions': 0},
      );
      return FlSpot(hour.toDouble(), (activity['sessions'] ?? 0).toDouble());
    });

    return Card(
      elevation: 4,
      child: Padding(
        padding: const EdgeInsets.all(16.0),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Session Activity by Hour',
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 16),
            SizedBox(
              height: 250,
              child: LineChart(
                LineChartData(
                  gridData: FlGridData(show: true),
                  titlesData: FlTitlesData(
                    leftTitles: AxisTitles(
                      sideTitles: SideTitles(showTitles: true),
                    ),
                    bottomTitles: AxisTitles(
                      sideTitles: SideTitles(
                        showTitles: true,
                        getTitlesWidget: (value, meta) {
                          final hour = value.toInt();
                          if (hour % 4 == 0) {
                            return Text('${hour}h');
                          }
                          return const Text('');
                        },
                      ),
                    ),
                    topTitles: const AxisTitles(
                      sideTitles: SideTitles(showTitles: false),
                    ),
                    rightTitles: const AxisTitles(
                      sideTitles: SideTitles(showTitles: false),
                    ),
                  ),
                  borderData: FlBorderData(show: true),
                  lineBarsData: [
                    LineChartBarData(
                      spots: chartData,
                      isCurved: true,
                      color: Colors.blue,
                      barWidth: 3,
                      dotData: const FlDotData(show: false),
                      belowBarData: BarAreaData(
                        show: true,
                        color: Colors.blue.withOpacity(0.3),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildInteractionBreakdownChart() {
    final breakdown = _interactionBreakdown?.breakdown ?? [];
    if (breakdown.isEmpty) {
      return Card(
        elevation: 4,
        child: Padding(
          padding: const EdgeInsets.all(16.0),
          child: Column(
            children: [
              const Text(
                'Interaction Breakdown',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
              ),
              const SizedBox(height: 16),
              const Text('No interaction data available'),
            ],
          ),
        ),
      );
    }

    final colors = [
      Colors.blue,
      Colors.green,
      Colors.orange,
      Colors.red,
      Colors.purple,
    ];

    return Card(
      elevation: 4,
      child: Padding(
        padding: const EdgeInsets.all(16.0),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Interaction Types Breakdown',
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 16),
            SizedBox(
              height: 250,
              child: PieChart(
                PieChartData(
                  sectionsSpace: 2,
                  centerSpaceRadius: 40,
                  sections: breakdown.asMap().entries.map((entry) {
                    final index = entry.key;
                    final item = entry.value;
                    final interactionType = item['interaction_type'] ?? 'Unknown';
                    final count = (item['count'] ?? 0).toDouble();
                    return PieChartSectionData(
                      value: count,
                      title: '${interactionType.substring(0, interactionType.length > 10 ? 10 : interactionType.length)}\n${count.toInt()}',
                      color: colors[index % colors.length],
                      radius: 80,
                      titleStyle: const TextStyle(
                        fontSize: 10,
                        fontWeight: FontWeight.bold,
                        color: Colors.white,
                      ),
                    );
                  }).toList(),
                ),
              ),
            ),
            const SizedBox(height: 16),
            ...breakdown.asMap().entries.map((entry) {
              final index = entry.key;
              final item = entry.value;
              final interactionType = item['interaction_type'] ?? 'Unknown';
              final count = item['count'] ?? 0;
              return Padding(
                padding: const EdgeInsets.symmetric(vertical: 4.0),
                child: Row(
                  children: [
                    Container(
                      width: 16,
                      height: 16,
                      decoration: BoxDecoration(
                        color: colors[index % colors.length],
                        shape: BoxShape.circle,
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(interactionType),
                    ),
                    Text(
                      count.toString(),
                      style: const TextStyle(fontWeight: FontWeight.bold),
                    ),
                  ],
                ),
              );
            }),
          ],
        ),
      ),
    );
  }

  Widget _buildActivityChart() {
    final timeline = _overview?.activityTimeline ?? [];
    if (timeline.isEmpty) {
      return const SizedBox.shrink();
    }

    final chartData = timeline.map((activity) {
      final hour = DateTime.parse(activity['hour']).hour;
      final impressions = (activity['impressions'] ?? 0).toDouble();
      final interactions = (activity['interactions'] ?? 0).toDouble();
      final sessions = (activity['sessions'] ?? 0).toDouble();
      return {
        'hour': hour.toDouble(),
        'impressions': impressions,
        'interactions': interactions,
        'sessions': sessions,
      };
    }).toList();

    return Card(
      elevation: 4,
      child: Padding(
        padding: const EdgeInsets.all(16.0),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Activity Comparison',
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 16),
            SizedBox(
              height: 250,
              child: BarChart(
                BarChartData(
                  alignment: BarChartAlignment.spaceAround,
                  maxY: chartData.map((d) => [
                    d['impressions'],
                    d['interactions'],
                    d['sessions'],
                  ].reduce((a, b) => a > b ? a : b)).reduce((a, b) => a > b ? a : b) * 1.2,
                  barGroups: chartData.map((data) {
                    return BarChartGroupData(
                      x: data['hour']!.toInt(),
                      barRods: [
                        BarChartRodData(
                          toY: data['impressions']!,
                          color: Colors.blue,
                          width: 8,
                        ),
                        BarChartRodData(
                          toY: data['interactions']!,
                          color: Colors.green,
                          width: 8,
                        ),
                        BarChartRodData(
                          toY: data['sessions']!,
                          color: Colors.orange,
                          width: 8,
                        ),
                      ],
                    );
                  }).toList(),
                  titlesData: FlTitlesData(
                    show: true,
                    bottomTitles: AxisTitles(
                      sideTitles: SideTitles(
                        showTitles: true,
                        getTitlesWidget: (value, meta) {
                          final hour = value.toInt();
                          if (hour % 4 == 0) {
                            return Text('${hour}h');
                          }
                          return const Text('');
                        },
                      ),
                    ),
                    leftTitles: AxisTitles(
                      sideTitles: SideTitles(showTitles: true),
                    ),
                  ),
                ),
              ),
            ),
            const SizedBox(height: 16),
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                _buildLegendItem('Impressions', Colors.blue),
                const SizedBox(width: 16),
                _buildLegendItem('Interactions', Colors.green),
                const SizedBox(width: 16),
                _buildLegendItem('Sessions', Colors.orange),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildLegendItem(String label, Color color) {
    return Row(
      children: [
        Container(
          width: 16,
          height: 16,
          decoration: BoxDecoration(color: color, shape: BoxShape.circle),
        ),
        const SizedBox(width: 4),
        Text(label),
      ],
    );
  }

  Widget _buildStatsCard() {
    final stats = _overview!.overview;

    return Card(
      elevation: 4,
      child: Padding(
        padding: const EdgeInsets.all(16.0),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Game Overview',
              style: TextStyle(
                fontSize: 20,
                fontWeight: FontWeight.bold,
                color: Color(0xFF2E5984),
              ),
            ),
            const SizedBox(height: 16),
            Row(
              children: [
                Expanded(
                  child: _buildStatItem(
                    'Active Assets',
                    '${stats['total_active_assets'] ?? 0}',
                    Icons.image,
                    Colors.blue,
                  ),
                ),
                Expanded(
                  child: _buildStatItem(
                    'Total Assets',
                    '${stats['total_assets'] ?? 0}',
                    Icons.folder,
                    Colors.green,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 16),
            Row(
              children: [
                Expanded(
                  child: _buildStatItem(
                    'Sessions (24h)',
                    '${stats['sessions_24h'] ?? 0}',
                    Icons.play_circle,
                    Colors.orange,
                  ),
                ),
                Expanded(
                  child: _buildStatItem(
                    'Sessions (7d)',
                    '${stats['sessions_7d'] ?? 0}',
                    Icons.trending_up,
                    Colors.purple,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 16),
            Row(
              children: [
                Expanded(
                  child: _buildStatItem(
                    'Impressions (24h)',
                    '${stats['impressions_24h'] ?? 0}',
                    Icons.visibility,
                    Colors.teal,
                  ),
                ),
                Expanded(
                  child: _buildStatItem(
                    'Interactions (24h)',
                    '${stats['interactions_24h'] ?? 0}',
                    Icons.touch_app,
                    Colors.red,
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildStatItem(
    String label,
    String value,
    IconData icon,
    Color color,
  ) {
    return Column(
      children: [
        Icon(icon, color: color, size: 32),
        const SizedBox(height: 8),
        Text(
          value,
          style: TextStyle(
            fontSize: 24,
            fontWeight: FontWeight.bold,
            color: color,
          ),
        ),
        Text(
          label,
          style: const TextStyle(fontSize: 12, color: Colors.grey),
          textAlign: TextAlign.center,
        ),
      ],
    );
  }

  Widget _buildTopAssetsCard() {
    return Card(
      elevation: 4,
      child: Padding(
        padding: const EdgeInsets.all(16.0),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Top Performing Assets',
              style: TextStyle(
                fontSize: 20,
                fontWeight: FontWeight.bold,
                color: Color(0xFF2E5984),
              ),
            ),
            const SizedBox(height: 16),
            if (_overview!.topAssets.isEmpty)
              const Text('No asset data available')
            else
              ...(_overview!.topAssets.take(5).map(
                    (asset) => Padding(
                      padding: const EdgeInsets.symmetric(vertical: 4.0),
                      child: Row(
                        children: [
                          CircleAvatar(
                            radius: 16,
                            backgroundColor: Colors.blue[100],
                            child: const Icon(Icons.image, size: 16),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  asset['name'] ?? 'Unknown Asset',
                                  style: const TextStyle(
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                                Text(
                                  '${asset['impressions'] ?? 0} impressions',
                                  style: TextStyle(
                                    fontSize: 12,
                                    color: Colors.grey[600],
                                  ),
                                ),
                              ],
                            ),
                          ),
                          Text(
                            '${asset['click_through_rate']?.toStringAsFixed(1) ?? '0.0'}%',
                            style: TextStyle(
                              fontWeight: FontWeight.bold,
                              color: Colors.green[700],
                            ),
                          ),
                        ],
                      ),
                    ),
                  )),
          ],
        ),
      ),
    );
  }

  Widget _buildActivityTimelineCard() {
    return Card(
      elevation: 4,
      child: Padding(
        padding: const EdgeInsets.all(16.0),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Recent Activity (24h)',
              style: TextStyle(
                fontSize: 20,
                fontWeight: FontWeight.bold,
                color: Color(0xFF2E5984),
              ),
            ),
            const SizedBox(height: 16),
            if (_overview!.activityTimeline.isEmpty)
              const Text('No activity data available')
            else
              SizedBox(
                height: 200,
                child: ListView.builder(
                  scrollDirection: Axis.horizontal,
                  itemCount: _overview!.activityTimeline.length,
                  itemBuilder: (context, index) {
                    final activity = _overview!.activityTimeline[index];
                    final hour = DateTime.parse(activity['hour']).hour;
                    final impressions = activity['impressions'] ?? 0;
                    final interactions = activity['interactions'] ?? 0;
                    final sessions = activity['sessions'] ?? 0;

                    return Container(
                      width: 80,
                      margin: const EdgeInsets.only(right: 8),
                      child: Column(
                        children: [
                          Expanded(
                            child: Column(
                              mainAxisAlignment: MainAxisAlignment.end,
                              children: [
                                Container(
                                  height: (impressions / 10).clamp(10.0, 100.0),
                                  width: 20,
                                  decoration: BoxDecoration(
                                    color: Colors.blue[300],
                                    borderRadius: BorderRadius.circular(4),
                                  ),
                                ),
                                const SizedBox(height: 2),
                                Container(
                                  height: (interactions / 10).clamp(10.0, 100.0),
                                  width: 20,
                                  decoration: BoxDecoration(
                                    color: Colors.green[300],
                                    borderRadius: BorderRadius.circular(4),
                                  ),
                                ),
                                const SizedBox(height: 2),
                                Container(
                                  height: (sessions / 10).clamp(10.0, 100.0),
                                  width: 20,
                                  decoration: BoxDecoration(
                                    color: Colors.orange[300],
                                    borderRadius: BorderRadius.circular(4),
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 8),
                          Text(
                            '$hour:00',
                            style: const TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ],
                      ),
                    );
                  },
                ),
              ),
          ],
        ),
      ),
    );
  }

  Widget _buildSessionDetailsCard() {
    final stats = _sessionStats?.sessionStats ?? {};
    return Card(
      elevation: 4,
      child: Padding(
        padding: const EdgeInsets.all(16.0),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Session Statistics',
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 16),
            _buildDetailRow('Total Sessions', '${stats['total_sessions'] ?? 0}'),
            _buildDetailRow('Avg Duration', '${stats['avg_duration_ms'] ?? 0} ms'),
            _buildDetailRow('Unique Users', '${stats['unique_users'] ?? 0}'),
          ],
        ),
      ),
    );
  }

  Widget _buildInteractionDetailsCard() {
    final breakdown = _interactionBreakdown?.breakdown ?? [];
    return Card(
      elevation: 4,
      child: Padding(
        padding: const EdgeInsets.all(16.0),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Interaction Details',
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 16),
            ...breakdown.map((item) => _buildDetailRow(
                  item['interaction_type'] ?? 'Unknown',
                  '${item['count'] ?? 0}',
                )),
          ],
        ),
      ),
    );
  }

  Widget _buildDetailRow(String label, String value) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8.0),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label),
          Text(
            value,
            style: const TextStyle(fontWeight: FontWeight.bold),
          ),
        ],
      ),
    );
  }
}
