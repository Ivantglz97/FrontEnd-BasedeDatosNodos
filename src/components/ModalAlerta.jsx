import { MdCheckCircleOutline, MdErrorOutline, MdInfoOutline } from 'react-icons/md';

export default function ModalAlerta({ visible, mensaje, tipo = 'info', onClose }) {
  if (!visible) return null;

  const iconos = {
    exito: <MdCheckCircleOutline size={32} color="#00e6ac" />,
    error: <MdErrorOutline size={32} color="#ff5252" />,
    info: <MdInfoOutline size={32} color="#64b5f6" />
  };

  const coloresFondo = {
    exito: 'rgba(0, 230, 172, 0.15)',
    error: 'rgba(255, 82, 82, 0.15)',
    info: 'rgba(100, 181, 246, 0.15)'
  };

  return (
    <div className="modal-overlay-cristal" style={{ zIndex: 9999 }}>
      <div className="modal-contenido-cristal" style={{ width: '90%', maxWidth: '350px', textAlign: 'center', padding: '1.5rem' }}>
        <div style={{ width: '56px', height: '56px', borderRadius: '50%', background: coloresFondo[tipo], display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem auto' }}>
          {iconos[tipo]}
        </div>
        <h2 style={{ margin: '0 0 0.5rem 0', fontSize: '1.25rem', color: '#ffffff' }}>
          {tipo === 'exito' ? '¡Éxito!' : tipo === 'error' ? 'Atención' : 'Información'}
        </h2>
        <p style={{ color: '#aaaaaa', fontSize: '0.95rem', marginBottom: '1.5rem', whiteSpace: 'pre-wrap', lineHeight: '1.4' }}>
          {mensaje}
        </p>
        <button className="btn-estilo-cristal-grande" onClick={onClose} style={{ width: '100%', justifyContent: 'center', padding: '0.7rem' }}>
          Aceptar
        </button>
      </div>
    </div>
  );
}
