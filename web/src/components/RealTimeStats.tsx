import { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, PieChart, Pie } from 'recharts';
import type { Detection } from '../utils/yolo';

interface RealTimeStatsProps {
  currentDetections: Detection[];
}

const COLORS = ['#00FFFF', '#FFBF00', '#FF00FF', '#0000FF']; // Matches yolo.ts colors

export default function RealTimeStats({ currentDetections }: RealTimeStatsProps) {
  const [data, setData] = useState<{name: string, count: number, fill: string}[]>([]);

  useEffect(() => {
    // Process detections to get counts per class
    const counts = {
      "Grieta Longitudinal": 0,
      "Grieta Transversal": 0,
      "Piel de Cocodrilo": 0,
      "Bache": 0
    };

    currentDetections.forEach(d => {
        if (d.label in counts) {
            // @ts-ignore
            counts[d.label]++;
        }
    });

    const chartData = [
      { name: "Longitudinal", count: counts["Grieta Longitudinal"], fill: COLORS[0] },
      { name: "Transversal", count: counts["Grieta Transversal"], fill: COLORS[1] },
      { name: "Cocodrilo", count: counts["Piel de Cocodrilo"], fill: COLORS[2] },
      { name: "Bache", count: counts["Bache"], fill: COLORS[3] }
    ];
    
    setData(chartData);
  }, [currentDetections]);

  return (
    <div className="glass card" style={{height: '100%', minHeight: '300px', display: 'flex', flexDirection: 'column'}}>
        <h3 style={{marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
            <span style={{width: 8, height: 8, borderRadius: '50%', background: '#ff0000', display: 'inline-block', boxShadow: '0 0 10px #ff0000'}}></span>
            Live Analytics
        </h3>
        
        <div style={{flex: 1, minHeight: '300px', display: 'flex', flexDirection: 'column', gap: '1rem'}}>
             <div style={{flex: 1, minHeight: '150px', position: 'relative'}}>
                <div style={{position: 'absolute', inset: 0}}>
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data} layout="vertical" margin={{ left: 0 }}>
                            <XAxis type="number" hide />
                            <YAxis dataKey="name" type="category" width={80} tick={{fill: '#aaa', fontSize: 10}} interval={0} />
                            <Tooltip 
                                contentStyle={{backgroundColor: 'rgba(0,0,0,0.8)', border: '1px solid #333', borderRadius: '4px'}}
                                itemStyle={{color: '#fff'}}
                                cursor={{fill: 'rgba(255,255,255,0.05)'}}
                            />
                            <Bar dataKey="count" radius={[0, 4, 4, 0]} barSize={15}>
                                {data.map((entry, index) => (
                                    <Cell key={`cell-${index}`} fill={entry.fill} />
                                ))}
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </div>
             </div>
             
             {currentDetections.length > 0 && (
                 <div style={{height: '150px', position: 'relative'}}>
                     <div style={{position: 'absolute', inset: 0}}>
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie
                                    data={data}
                                    cx="50%"
                                    cy="50%"
                                    innerRadius={40}
                                    outerRadius={60}
                                    paddingAngle={5}
                                    dataKey="count"
                                >
                                    {data.map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={entry.fill} />
                                    ))}
                                </Pie>
                            </PieChart>
                        </ResponsiveContainer>
                    </div>
                 </div>
             )}
        </div>

        <div style={{display: 'flex', justifyContent: 'space-around', marginTop: '1rem', borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: '1rem'}}>
            <div style={{textAlign: 'center'}}>
                <div style={{fontSize: '1.5rem', fontWeight: 'bold'}}>{currentDetections.length}</div>
                <div style={{fontSize: '0.7rem', color: '#888'}}>OBJETOS</div>
            </div>
             <div style={{textAlign: 'center'}}>
                <div style={{fontSize: '1.5rem', fontWeight: 'bold'}}>
                    {currentDetections.length > 0 ? (Math.max(...currentDetections.map(d => d.conf)) * 100).toFixed(0) : 0}%
                </div>
                <div style={{fontSize: '0.7rem', color: '#888'}}>MAX CONF</div>
            </div>
        </div>
    </div>
  );
}
