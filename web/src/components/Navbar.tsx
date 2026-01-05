import { Activity, Github, ShieldCheck } from 'lucide-react';

export default function Navbar() {
  return (
    <nav className="glass" style={{
        position: 'sticky', 
        top: 0, 
        zIndex: 100, 
        padding: '1rem 2rem', 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center',
        borderBottom: '1px solid var(--glass-border)',
        marginBottom: '2rem'
    }}>
      <div style={{display: 'flex', alignItems: 'center', gap: '0.75rem'}}>
        <div style={{
            background: 'linear-gradient(135deg, var(--color-primary), #8b5cf6)', 
            padding: '0.5rem', 
            borderRadius: '0.5rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
        }}>
            <Activity color="white" size={24} />
        </div>
        <div>
            <h1 style={{fontSize: '1.25rem', fontWeight: 700, margin: 0, lineHeight: 1}}>GUARD</h1>
            <span style={{fontSize: '0.75rem', color: 'var(--color-text-dim)', letterSpacing: '0.05em'}}>NEURAL DETECTION SYSTEM</span>
        </div>
      </div>

      <div className="nav-links desktop-only" style={{display: 'flex', gap: '2rem', alignItems: 'center'}}> 
        {/* Hidden on mobile via CSS later if needed, but for now inline style override */}
        <a href="#" style={{color: 'var(--color-text)', textDecoration: 'none', fontSize: '0.9rem', fontWeight: 500}}>Dashboard</a>
        <a href="#" style={{color: 'var(--color-text-dim)', textDecoration: 'none', fontSize: '0.9rem', fontWeight: 500}}>Estadísticas</a>
        <a href="#" style={{color: 'var(--color-text-dim)', textDecoration: 'none', fontSize: '0.9rem', fontWeight: 500}}>Configuración</a>
      </div>

      <div style={{display: 'flex', alignItems: 'center', gap: '1rem'}}>
        <div style={{display: 'flex', alignItems: 'center', gap: '0.5rem',  background: 'rgba(0, 255, 128, 0.1)', padding: '0.4rem 0.8rem', borderRadius: '2rem', border: '1px solid rgba(0, 255, 128, 0.2)'}}>
            <ShieldCheck size={14} color="#00ff80" />
            <span style={{fontSize: '0.75rem', fontWeight: 600, color: '#00ff80'}}>SECURE MODEL</span>
        </div>
        <a href="https://github.com" target="_blank" rel="noreferrer" style={{color: 'var(--color-text-dim)', transition: 'color 0.2s'}}>
            <Github size={20} />
        </a>
      </div>
    </nav>
  );
}
