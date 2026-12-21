// Solo el inquilino firma, y solo un contrato activo que aún no está firmado (el servidor da 409 en otro caso)
export const puedeFirmar = ({ rol, contrato }) =>
  rol === 'inquilino' && contrato.estado === 'activo' && !contrato.terminos_aceptados

const SIN_FIRMA = {
  cancelado: 'Contrato cancelado: ya no se puede firmar',
  finalizado: 'Contrato finalizado: ya no se puede firmar'
}

// Lo que muestra el bloque de firma del inquilino mientras no ha firmado
export const textoSinFirma = (estado) => SIN_FIRMA[estado] || '⏳ Pendiente de firma'
