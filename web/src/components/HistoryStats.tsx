import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Download, Trash2, FileText } from 'lucide-react';

export interface Snapshot {
    id: number;
    timestamp: number;
    imageUrl: string;
    detections: { label: string; conf: number }[];
}

export interface SessionRecord {
    id: number;
    date: string;
    type: 'Video' | 'Camera';
    source?: string; // Video filename
    durationSeconds: number;
    snapshots?: Snapshot[];
    detectionsCount: {
        total: number;
        longitudinal: number;
        transversal: number;
        cocodrilo: number;
        bache: number;
    };
}

interface HistoryStatsProps {
    history: SessionRecord[];
    onClear: () => void;
}

export default function HistoryStats({ history, onClear }: HistoryStatsProps) {

  const generatePDF = (record?: SessionRecord) => {
    const doc = new jsPDF();
    const recordsToPrint = record ? [record] : history;
    const isDetailed = !!record;

    // Header
    doc.setFontSize(22);
    doc.text("GUARD - Reporte de Detección", 14, 20);
    
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(`Generado: ${new Date().toLocaleString()}`, 14, 30);
    
    if (isDetailed) {
         doc.text(`Reporte Detallado: ${record.source || record.type}`, 14, 35);
    } else {
         doc.text(`Total Sesiones: ${history.length}`, 14, 35);
    }

    let startY = 45;

    // Summary Table
    const tableData = recordsToPrint.map(h => [
        h.date,
        h.type + (h.source ? ` (${h.source})` : ''),
        `${h.durationSeconds}s`,
        h.detectionsCount.total,
        h.detectionsCount.longitudinal,
        h.detectionsCount.transversal,
        h.detectionsCount.cocodrilo,
        h.detectionsCount.bache
    ]);

    autoTable(doc, {
        startY: startY,
        head: [['Fecha', 'Origen', 'Duración', 'Total', 'Long.', 'Trans.', 'Cocodrilo', 'Bache']],
        body: tableData,
        theme: 'grid',
        headStyles: { fillColor: [66, 66, 66] },
    });
    
    // @ts-ignore
    startY = doc.lastAutoTable.finalY + 15;

    // Detailed Snapshots Section
    if (isDetailed && record.snapshots && record.snapshots.length > 0) {
        doc.setFontSize(16);
        doc.setTextColor(0);
        doc.text("Evidencia Visual Detectada", 14, startY);
        startY += 10;

        record.snapshots.forEach((snap, index) => {
            // Check page break
            if (startY > 250) {
                doc.addPage();
                startY = 20;
            }

            try {
                // Add Image
                doc.addImage(snap.imageUrl, 'JPEG', 14, startY, 120, 90);
                
                // Add Metadata next to image
                doc.setFontSize(10);
                doc.text(`Captura #${index + 1}`, 140, startY + 10);
                doc.text(`Tiempo: ${new Date(snap.timestamp).toLocaleTimeString()}`, 140, startY + 18);
                
                doc.text("Daños Identificados:", 140, startY + 30);
                snap.detections.forEach((d, i) => {
                     doc.text(`- ${d.label} (${(d.conf * 100).toFixed(0)}%)`, 140, startY + 38 + (i*6));
                });

                startY += 100; // Move down for next image
            } catch (e) {
                console.warn("Could not add image to PDF", e);
            }
        });
    }

    doc.save(isDetailed ? `GUARD_Reporte_${record.id}.pdf` : "GUARD_Reporte_General.pdf");
  };

  return (
    <div className="glass card" style={{marginTop: '2rem'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem'}}>
            <div>
                 <h2 style={{fontSize: '1.5rem', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
                    <FileText /> Historial de Sesiones
                 </h2>
                 <p style={{color: 'var(--color-text-dim)'}}>Registro completo por video y sesión.</p>
            </div>
            <div style={{display: 'flex', gap: '1rem'}}>
                <button className="btn-secondary" onClick={onClear} style={{color: '#ef4444', borderColor: 'rgba(239, 68, 68, 0.3)'}}>
                    <Trash2 size={16} /> Limpiar
                </button>
                <button className="btn-primary" onClick={() => generatePDF()}>
                    <Download size={16} /> PDF General
                </button>
            </div>
        </div>

        {history.length === 0 ? (
            <div style={{textAlign: 'center', padding: '3rem', color: '#666', border: '1px dashed #333', borderRadius: '0.5rem'}}>
                No hay sesiones registradas aún. Sube un video para comenzar.
            </div>
        ) : (
            <div style={{overflowX: 'auto'}}>
                <table style={{width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem'}}>
                    <thead>
                        <tr style={{borderBottom: '1px solid #333', textAlign: 'left', color: '#888'}}>
                            <th style={{padding: '1rem'}}>FECHA</th>
                            <th style={{padding: '1rem'}}>ORIGEN</th>
                            <th style={{padding: '1rem'}}>TOTAL</th>
                            <th style={{padding: '1rem'}}>ACCIONES</th>
                        </tr>
                    </thead>
                    <tbody>
                        {history.map((record) => (
                            <tr key={record.id} style={{borderBottom: '1px solid rgba(255,255,255,0.05)'}}>
                                <td style={{padding: '1rem'}}>{record.date}</td>
                                <td style={{padding: '1rem'}}>
                                    <div style={{display: 'flex', flexDirection: 'column'}}>
                                        <span style={{
                                            padding: '0.2rem 0.6rem', 
                                            borderRadius: '1rem', 
                                            background: record.type === 'Video' ? 'rgba(59, 130, 246, 0.2)' : 'rgba(139, 92, 246, 0.2)',
                                            color: record.type === 'Video' ? '#60a5fa' : '#a78bfa',
                                            fontSize: '0.75rem',
                                            width: 'fit-content',
                                            marginBottom: '0.25rem'
                                        }}>
                                            {record.type}
                                        </span>
                                        {record.source && <span style={{fontSize: '0.8rem', color: '#ccc'}}>{record.source}</span>}
                                    </div>
                                </td>
                                <td style={{padding: '1rem', fontWeight: 'bold'}}>{record.detectionsCount.total} daños</td>
                                <td style={{padding: '1rem'}}>
                                    <button 
                                        className="btn-secondary" 
                                        style={{fontSize: '0.8rem', padding: '0.4rem 0.8rem'}}
                                        onClick={() => generatePDF(record)}
                                    >
                                        <FileText size={14} style={{marginRight: 4}} /> reporte detallado
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        )}
    </div>
  );
}
