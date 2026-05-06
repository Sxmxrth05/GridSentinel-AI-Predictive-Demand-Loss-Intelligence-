import React from 'react';
import {
    LineChart, Line, XAxis, YAxis, CartesianGrid,
    Tooltip, ResponsiveContainer
} from 'recharts';

const TheftChart = ({ data }) => {
    // 1. Safety check to prevent rendering empty components
    if (!data || !data.dtw_series) {
        return (
            <div style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                height: '100%', backgroundColor: '#0a0a0a',
                border: '1px solid rgba(6, 95, 70, 0.2)', borderRadius: '12px'
            }}>
                <p style={{ color: '#6b7280', fontFamily: 'monospace', fontSize: '14px', animation: 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite' }}>
                    Initializing DTW Engine... No telemetry available.
                </p>
            </div>
        );
    }

    return (
        <div style={{
            backgroundColor: '#0a0a0a', padding: '16px', border: '1px solid rgba(6, 95, 70, 0.2)',
            borderRadius: '12px', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            minHeight: '450px',
            width: '100%', boxSizing: 'border-box',
            display: 'flex', flexDirection: 'column'
        }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexShrink: 0 }}>
                <div>
                    <h3 style={{
                        color: '#4ade80', fontSize: '12px', fontFamily: 'monospace',
                        textTransform: 'uppercase', letterSpacing: '0.2em', margin: 0
                    }}>
                        Divergence Analysis // DTW Logic
                    </h3>
                    <p style={{ color: '#6b7280', fontSize: '9px', fontFamily: 'monospace', marginTop: '4px', marginBottom: 0 }}>
                        ASSET_ID: {data.meter_id}
                    </p>
                </div>
                <span style={{
                    color: '#ef4444', fontSize: '10px', fontFamily: 'monospace',
                    backgroundColor: 'rgba(239, 68, 68, 0.1)', padding: '4px 8px', borderRadius: '4px',
                }}>
                    ● ANOMALY DETECTED
                </span>
            </div>

            <div style={{ height: '300px', width: '100%', marginTop: '10px', overflow: 'hidden' }}>
                <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                        data={data.dtw_series}
                        margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                    >
                        <CartesianGrid strokeDasharray="3 3" stroke="#10b98110" vertical={false} />
                        <XAxis
                            dataKey="hour"
                            stroke="#4ade80"
                            fontSize={10}
                            tickLine={false}
                            axisLine={false}
                            dy={10}
                        />
                        <YAxis
                            stroke="#4ade80"
                            fontSize={10}
                            tickLine={false}
                            axisLine={false}
                            tickFormatter={(value) => `${value}kW`}
                        />
                        <Tooltip
                            contentStyle={{
                                backgroundColor: '#000',
                                border: '1px solid #065f46',
                                fontSize: '12px',
                                borderRadius: '8px'
                            }}
                            itemStyle={{ color: '#4ade80' }}
                            cursor={{ stroke: '#10b98140', strokeWidth: 2 }}
                        />

                        {/* Peer Group Average (Baseline) */}
                        <Line
                            type="monotone"
                            dataKey="peer_avg"
                            stroke="#6b7280"
                            strokeDasharray="5 5"
                            dot={false}
                            strokeWidth={2}
                        />

                        {/* Target Meter (Actual Consumption) */}
                        <Line
                            type="monotone"
                            dataKey="target"
                            stroke="#ef4444"
                            dot={false}
                            strokeWidth={3}
                        />
                    </LineChart>
                </ResponsiveContainer>
            </div>

            <div style={{
                marginTop: '20px', display: 'flex', justifyContent: 'space-between',
                fontSize: '10px', fontFamily: 'monospace',
                borderTop: '1px solid rgba(6, 95, 70, 0.2)', paddingTop: '12px'
            }}>
                <div>
                    <span style={{ color: '#6b7280', textTransform: 'uppercase' }}>Detection Logic</span>
                    <p style={{ color: '#10b981', marginTop: '4px', fontWeight: 'bold', margin: '0' }}>DTW + ISOLATION FOREST</p>
                </div>
                <div style={{ textAlign: 'right' }}>
                    <span style={{ color: '#6b7280', textTransform: 'uppercase' }}>Confidence Level</span>
                    <p style={{ color: '#ef4444', marginTop: '4px', fontWeight: 'bold', margin: '0' }}>
                        {data.cass_score ? `${data.cass_score.toFixed(1)}%` : 'N/A'}
                    </p>
                </div>
            </div>
        </div>
    );
};
export default TheftChart;