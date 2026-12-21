import { useEffect, useState } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { getMiPerfilComo, getReservas, getContratos, getPagos,
  registrarPago, cancelarContrato, enviarMensaje,
  subirComprobante, crearSesionPago, verificarSesionPago, createCalificacion,
  getConfigComisiones } from '../services/api'
import { calcularCargo, formatoL } from '../utils/comisiones'

const LIMITE_EFECTIVO = 10000

function MisReservas() {
  const { usuario } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()

  const [inquilinoActual, setInquilinoActual] = useState(null)
  const [reservas, setReservas] = useState([])
  const [contratos, setContratos] = useState([])
  const [pagos, setPagos] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [exito, setExito] = useState(null)
  const [procesando, setProcesando] = useState(null)
  const [pctInquilino, setPctInquilino] = useState(0)

  const [formPago, setFormPago] = useState({})
  const [archivoComprobante, setArchivoComprobante] = useState({})
  const [formCalificacion, setFormCalificacion] = useState({})
  const [enviandoCalificacion, setEnviandoCalificacion] = useState(null)

  useEffect(() => {
    if (!usuario) return
    getMiPerfilComo('inquilino')
      .then(setInquilinoActual)
      .catch(() => setInquilinoActual(null))
  }, [usuario])

  const cargarDatos = () => {
    Promise.all([getReservas(), getContratos(), getPagos()])
      .then(([resReservas, resContratos, resPagos]) => {
        setReservas(resReservas.data)
        setContratos(resContratos.data)
        setPagos(resPagos.data)
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }

  useEffect(() => {
    cargarDatos()
    getConfigComisiones()
      .then(res => setPctInquilino(Number(res.data.pct_inquilino) || 0))
      .catch(() => setPctInquilino(0))
  }, [])

  useEffect(() => {
    const pago = searchParams.get('pago')
    const sessionId = searchParams.get('session_id')
    const idContrato = searchParams.get('id_contrato')

    if (pago === 'exito' && sessionId && idContrato) {
      const confirmarPagoTarjeta = async () => {
        let res
        try {
          res = await verificarSesionPago({ session_id: sessionId })
        } catch (err) {
          const estado = err.response?.status
          // Sin sesión, sin red o con el servidor caído se conserva la URL para reintentar al recargar
          if (!estado || estado === 401 || estado >= 500) {
            setError('No se pudo confirmar el pago con Stripe. Recarga la página para intentarlo de nuevo.')
          } else {
            setError(err.response.data?.error || 'No se pudo confirmar el pago con Stripe.')
            setSearchParams({})
          }
          return
        }

        try {
          if (res.data.confirmado) {
            // Respaldo: el backend anterior no registra el pago al verificar la sesión
            if (!res.data.registrado) {
              await registrarPago({
                id_contrato: idContrato,
                monto: res.data.monto,
                metodo_pago: 'tarjeta',
                referencia: sessionId
              })
            }
            setExito('Pago con tarjeta registrado correctamente')
            cargarDatos()
            setTimeout(() => setExito(null), 4000)
          }
        } catch {
          setError('Stripe confirmó el pago, pero no se pudo registrar. Contacta a soporte antes de volver a pagar.')
        } finally {
          setSearchParams({})
        }
      }
      void confirmarPagoTarjeta()
    } else if (pago === 'cancelado') {
      setError('El pago con tarjeta fue cancelado.')
      setSearchParams({})
    }
  }, [])

  if (!usuario || loading) return <p style={styles.mensaje}>Cargando tus reservas...</p>

  if (!inquilinoActual) {
    return (
      <p style={styles.mensaje}>
        No encontramos un perfil de inquilino asociado a tu cuenta. Intenta cerrar sesión y volver a entrar.
      </p>
    )
  }

  const misReservas = reservas.filter(reserva => reserva.id_inquilino === inquilinoActual.id_inquilino)

  const reservasConDetalle = misReservas.map(reserva => {
    const contrato = contratos.find(contratoCandidato => contratoCandidato.id_reserva === reserva.id_reserva)
    const pagosDelContrato = contrato ? pagos.filter(pago => pago.id_contrato === contrato.id_contrato) : []
    const totalPagado = pagosDelContrato
      .filter(pago => pago.estado === 'completado')
      .reduce((suma, pago) => suma + Number.parseFloat(pago.monto), 0)
    return { ...reserva, contrato, pagosDelContrato, totalPagado }
  })

  const handleChangePago = (id_contrato, campo, valor) => {
    setFormPago({
      ...formPago,
      [id_contrato]: { ...formPago[id_contrato], [campo]: valor }
    })
  }

  const handleSeleccionarComprobante = (id_contrato, file) => {
    setArchivoComprobante({ ...archivoComprobante, [id_contrato]: file })
  }

  const handleRegistrarPago = async (reserva) => {
    const id_contrato = reserva.contrato.id_contrato
    const datosPago = formPago[id_contrato] || {}

    if (!datosPago.monto || !datosPago.metodo_pago) {
      setError('Completa el monto y el método de pago')
      return
    }

    const totalAEntregar = Number.parseFloat(datosPago.monto) + calcularCargo(datosPago.monto, pctInquilino)
    if (datosPago.metodo_pago === 'efectivo' && totalAEntregar > LIMITE_EFECTIVO) {
      setError('El pago en efectivo no puede superar L. 10,000.00 en total (incluye el cargo de servicio). Para montos mayores usa transferencia o tarjeta.')
      return
    }

    setError(null)
    setProcesando(id_contrato)

    try {
      if (datosPago.metodo_pago === 'tarjeta') {
        const res = await crearSesionPago({
          id_contrato,
          monto: Number.parseFloat(datosPago.monto),
          titulo_propiedad: reserva.PROPIEDADES?.titulo
        })
        window.location.href = res.data.url
        return
      }

      let referencia = datosPago.referencia || null

      if (datosPago.metodo_pago === 'transferencia') {
        const archivo = archivoComprobante[id_contrato]
        if (!archivo) {
          setError('Adjunta una captura de la transferencia antes de continuar')
          setProcesando(null)
          return
        }
        const formData = new FormData()
        formData.append('comprobante', archivo)
        formData.append('id_contrato', id_contrato)
        const resSubida = await subirComprobante(formData)
        referencia = resSubida.data.url
      }

      await registrarPago({
        id_contrato,
        monto: Number.parseFloat(datosPago.monto),
        metodo_pago: datosPago.metodo_pago,
        referencia
      })

      if (datosPago.metodo_pago === 'efectivo') {
        await enviarMensaje({
          id_propiedad: reserva.id_propiedad,
          id_propietario: reserva.PROPIEDADES?.id_propietario,
          id_inquilino: reserva.id_inquilino,
          remitente: 'inquilino',
          contenido: `💵 Avisé un pago en efectivo por "${reserva.PROPIEDADES?.titulo}": L. ${formatoL(datosPago.monto)} de alquiler + L. ${formatoL(calcularCargo(datosPago.monto, pctInquilino))} de cargo de servicio = L. ${formatoL(totalAEntregar)} en total. Por favor confírmalo en tu panel cuando lo recibas.`
        }).catch(() => {})
      }

      setFormPago({ ...formPago, [id_contrato]: {} })
      setArchivoComprobante({ ...archivoComprobante, [id_contrato]: null })
      setExito(datosPago.metodo_pago === 'efectivo'
        ? `Aviso enviado. Entrega L. ${formatoL(totalAEntregar)} al propietario; el pago contará cuando él confirme que lo recibió.`
        : 'Pago registrado correctamente')
      cargarDatos()
      setTimeout(() => setExito(null), 5000)
    } catch (err) {
      setError(err.response?.data?.error || 'Error al registrar el pago. Intenta de nuevo.')
    } finally {
      setProcesando(null)
    }
  }

  const handleCancelar = async (reserva) => {
    if (!reserva.contrato) return
    setProcesando(reserva.contrato.id_contrato)
    setError(null)
    try {
      await cancelarContrato({ id_contrato: reserva.contrato.id_contrato })
      await enviarMensaje({
        id_propiedad: reserva.id_propiedad,
        id_propietario: reserva.PROPIEDADES?.id_propietario,
        id_inquilino: reserva.id_inquilino,
        remitente: 'inquilino',
        contenido: `⚠️ El inquilino canceló el contrato de "${reserva.PROPIEDADES?.titulo}".`
      }).catch(() => {})
      setExito('Contrato cancelado')
      cargarDatos()
      setTimeout(() => setExito(null), 3000)
    } catch (err) {
      setError('Error al cancelar el contrato. Intenta de nuevo.')
    } finally {
      setProcesando(null)
    }
  }

  const handleCambiarPuntuacion = (id_contrato, puntuacion) => {
    setFormCalificacion({
      ...formCalificacion,
      [id_contrato]: { ...formCalificacion[id_contrato], puntuacion }
    })
  }

  const handleCambiarComentario = (id_contrato, comentario) => {
    setFormCalificacion({
      ...formCalificacion,
      [id_contrato]: { ...formCalificacion[id_contrato], comentario }
    })
  }

  const handleEnviarCalificacion = async (id_contrato) => {
    const datosCalificacion = formCalificacion[id_contrato] || {}
    if (!datosCalificacion.puntuacion) {
      setError('Selecciona una puntuación antes de enviar tu calificación')
      return
    }

    setEnviandoCalificacion(id_contrato)
    setError(null)
    try {
      await createCalificacion({
        id_contrato,
        tipo_autor: 'inquilino',
        puntuacion: datosCalificacion.puntuacion,
        comentario: datosCalificacion.comentario || null
      })
      setExito('¡Gracias por tu calificación!')
      cargarDatos()
      setTimeout(() => setExito(null), 3000)
    } catch (err) {
      setError('Error al enviar la calificación. Intenta de nuevo.')
    } finally {
      setEnviandoCalificacion(null)
    }
  }

  return (
    <div style={styles.container}>
      <h2 style={styles.titulo}>Mis reservas</h2>

      {error && <p style={styles.error}>{error}</p>}
      {exito && <p style={styles.exito}>✅ {exito}</p>}

      {reservasConDetalle.length === 0 ? (
        <p style={styles.mensaje}>Todavía no has solicitado ninguna reserva.</p>
      ) : (
        <div style={styles.lista}>
          {reservasConDetalle.map(reserva => {
            const metodoSeleccionado = formPago[reserva.contrato?.id_contrato]?.metodo_pago

            return (
              <div key={reserva.id_reserva} style={styles.card}>
                <div style={styles.cardHeader}>
                  <h3 style={styles.propiedadTitulo}>{reserva.PROPIEDADES?.titulo}</h3>
                  <span style={{
                    ...styles.badge,
                    backgroundColor:
                      reserva.estado === 'aprobada' ? 'var(--rt-verde)' :
                      reserva.estado === 'pendiente' ? '#ffc107' :
                      'var(--rt-rojo)',
                    color: reserva.estado === 'pendiente' ? '#4a3a00' : 'white'
                  }}>
                    {reserva.estado}
                  </span>
                </div>
                <p style={styles.fechas}>{reserva.fecha_inicio} al {reserva.fecha_fin}</p>

                {reserva.contrato && reserva.contrato.estado === 'activo' && (
                  <div style={styles.detalleContrato}>
                    {reserva.contrato.monto_total != null ? (
                      <p style={styles.lineaDetalle}>Total de la estadía: L. {reserva.contrato.monto_total}</p>
                    ) : (
                      <p style={styles.lineaDetalle}>Monto mensual: L. {reserva.contrato.monto_mensual}</p>
                    )}
                    <p style={styles.lineaDetalle}>Depósito requerido: L. {reserva.contrato.deposito}</p>
                    <p style={styles.lineaDetalle}>Total pagado: L. {reserva.totalPagado.toFixed(2)}</p>

                    {reserva.pagosDelContrato.length > 0 && (
                      <div style={styles.historialPagos}>
                        {reserva.pagosDelContrato.map(pago => (
                          <p key={pago.id_pago} style={styles.itemPago}>
                            L. {pago.monto}{Number(pago.comision_inquilino) > 0 && <span style={styles.cargoServicio}> (+ L. {formatoL(pago.comision_inquilino)} cargo de servicio)</span>} — {pago.metodo_pago} — {pago.fecha_pago}
                            {pago.estado === 'pendiente' && (
                              <span style={styles.etiquetaPendiente}>⏳ Pendiente de confirmación del propietario</span>
                            )}
                            {pago.estado === 'fallido' && (
                              <span style={styles.etiquetaRechazado}>
                                ✕ No confirmado por el propietario{pago.nota_resolucion ? `: ${pago.nota_resolucion}` : ''}
                              </span>
                            )}
                            {pago.referencia && pago.referencia.startsWith('http') && (
                              <> — <a href={pago.referencia} target="_blank" rel="noreferrer" style={styles.linkComprobante}>Ver comprobante</a></>
                            )}
                            {pago.estado === 'completado' && (
                              <> — <Link to={`/recibo/${pago.id_pago}`} style={styles.linkComprobante}>Ver recibo</Link></>
                            )}
                          </p>
                        ))}
                      </div>
                    )}

                    <div style={styles.formPago}>
                      <input
                        type="number"
                        placeholder="Monto a pagar"
                        value={formPago[reserva.contrato.id_contrato]?.monto || ''}
                        onChange={(e) => handleChangePago(reserva.contrato.id_contrato, 'monto', e.target.value)}
                        style={styles.inputPago}
                      />
                      <select
                        value={formPago[reserva.contrato.id_contrato]?.metodo_pago || ''}
                        onChange={(e) => handleChangePago(reserva.contrato.id_contrato, 'metodo_pago', e.target.value)}
                        style={styles.inputPago}
                      >
                        <option value="">Método de pago</option>
                        <option value="efectivo">Efectivo</option>
                        <option value="transferencia">Transferencia bancaria</option>
                        <option value="tarjeta">Tarjeta (pago en línea)</option>
                      </select>

                      {metodoSeleccionado === 'transferencia' && (
                        <>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,application/pdf"
                            onChange={(e) => handleSeleccionarComprobante(reserva.contrato.id_contrato, e.target.files[0])}
                            style={styles.inputPago}
                          />
                          <p style={styles.ayudaComprobante}>JPG, PNG, WEBP o PDF. Máximo 5 MB</p>
                        </>
                      )}

                      {metodoSeleccionado && Number.parseFloat(formPago[reserva.contrato.id_contrato]?.monto) > 0 && (
                        <p style={styles.desglose}>
                          Se aplican <strong>L. {formatoL(formPago[reserva.contrato.id_contrato].monto)}</strong> a tu contrato
                          {pctInquilino > 0 && <> + cargo de servicio de RenTuani ({pctInquilino}%): <strong>L. {formatoL(calcularCargo(formPago[reserva.contrato.id_contrato].monto, pctInquilino))}</strong></>}
                          {' '}= <strong>Total a pagar: L. {formatoL(Number.parseFloat(formPago[reserva.contrato.id_contrato].monto) + calcularCargo(formPago[reserva.contrato.id_contrato].monto, pctInquilino))}</strong>
                        </p>
                      )}

                      {metodoSeleccionado === 'efectivo' && (
                        <p style={styles.avisoEfectivo}>
                          💵 Máximo L. 10,000.00 en total por pago en efectivo (incluye el cargo de servicio). Entrega el dinero solo contra un recibo:
                          el pago cuenta cuando el propietario confirme que lo recibió.
                        </p>
                      )}

                      {metodoSeleccionado !== 'tarjeta' && metodoSeleccionado !== 'transferencia' && (
                        <input
                          type="text"
                          placeholder="Referencia (opcional)"
                          value={formPago[reserva.contrato.id_contrato]?.referencia || ''}
                          onChange={(e) => handleChangePago(reserva.contrato.id_contrato, 'referencia', e.target.value)}
                          style={styles.inputPago}
                        />
                      )}

                      <button
                        onClick={() => handleRegistrarPago(reserva)}
                        className="btn btn-primario btn-sm"
                        disabled={procesando === reserva.contrato.id_contrato}
                      >
                        {procesando === reserva.contrato.id_contrato
                          ? 'Procesando...'
                          : metodoSeleccionado === 'tarjeta' ? 'Pagar con tarjeta'
                          : metodoSeleccionado === 'efectivo' ? 'Avisar pago en efectivo' : 'Registrar pago'}
                      </button>
                    </div>

                    <div style={{ display: 'flex', gap: '0.6rem', marginTop: '0.8rem' }}>
                      <Link to={`/contrato/${reserva.contrato.id_contrato}`} className="btn btn-secundario btn-sm">
                        Ver / firmar contrato
                      </Link>
                      <button
                        onClick={() => handleCancelar(reserva)}
                        className="btn btn-peligro btn-sm"
                        disabled={procesando === reserva.contrato.id_contrato}
                      >
                        Cancelar este contrato
                      </button>
                    </div>
                  </div>
                )}

                {reserva.contrato && reserva.contrato.estado === 'cancelado' && (() => {
                  const miCalificacion = reserva.contrato.CALIFICACIONES?.find(calificacion => calificacion.tipo_autor === 'inquilino')
                  const calificacionPropietario = reserva.contrato.CALIFICACIONES?.find(calificacion => calificacion.tipo_autor === 'propietario')
                  const puntuacionSeleccionada = formCalificacion[reserva.contrato.id_contrato]?.puntuacion || 0

                  return (
                    <div style={styles.bloqueCalificacion}>
                      <p style={styles.avisoCancelado}>Este contrato fue cancelado.</p>

                      {calificacionPropietario && (
                        <p style={styles.calificacionRecibida}>
                          El propietario te calificó: {'★'.repeat(calificacionPropietario.puntuacion)}{'☆'.repeat(5 - calificacionPropietario.puntuacion)}
                          {calificacionPropietario.comentario && ` — "${calificacionPropietario.comentario}"`}
                        </p>
                      )}

                      {miCalificacion ? (
                        <p style={styles.calificacionEnviada}>
                          Tu calificación: {'★'.repeat(miCalificacion.puntuacion)}{'☆'.repeat(5 - miCalificacion.puntuacion)}
                          {miCalificacion.comentario && ` — "${miCalificacion.comentario}"`}
                        </p>
                      ) : (
                        <div style={styles.formCalificar}>
                          <p style={styles.tituloCalificar}>¿Cómo fue tu experiencia con este propietario?</p>
                          <div style={styles.estrellas}>
                            {[1, 2, 3, 4, 5].map(estrella => (
                              <button
                                key={estrella}
                                type="button"
                                onClick={() => handleCambiarPuntuacion(reserva.contrato.id_contrato, estrella)}
                                style={styles.botonEstrella}
                              >
                                {estrella <= puntuacionSeleccionada ? '★' : '☆'}
                              </button>
                            ))}
                          </div>
                          <textarea
                            placeholder="Comentario (opcional)"
                            value={formCalificacion[reserva.contrato.id_contrato]?.comentario || ''}
                            onChange={(e) => handleCambiarComentario(reserva.contrato.id_contrato, e.target.value)}
                            style={styles.textareaCalificar}
                          />
                          <button
                            onClick={() => handleEnviarCalificacion(reserva.contrato.id_contrato)}
                            className="btn btn-primario btn-sm"
                            disabled={enviandoCalificacion === reserva.contrato.id_contrato}
                          >
                            {enviandoCalificacion === reserva.contrato.id_contrato ? 'Enviando...' : 'Enviar calificación'}
                          </button>
                        </div>
                      )}
                    </div>
                  )
                })()}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

const styles = {
  desglose: {
    flexBasis: '100%',
    margin: 0,
    padding: '0.6rem 0.8rem',
    backgroundColor: '#eef4ff',
    border: '1px solid #c9dafc',
    borderRadius: '4px',
    fontSize: '0.88rem',
    color: '#1a3a6b',
    lineHeight: 1.4
  },
  cargoServicio: { color: '#777', fontSize: '0.85em' },
  ayudaComprobante: { flexBasis: '100%', margin: 0, fontSize: '0.8rem', color: '#888' },
  avisoEfectivo: {
    flexBasis: '100%',
    margin: 0,
    padding: '0.6rem 0.8rem',
    backgroundColor: '#fff8e1',
    border: '1px solid #ffe08a',
    borderRadius: '4px',
    fontSize: '0.85rem',
    color: '#6b5200',
    lineHeight: 1.4
  },
  etiquetaPendiente: {
    marginLeft: '0.5rem',
    padding: '0.1rem 0.5rem',
    backgroundColor: '#ffc107',
    color: '#4a3a00',
    borderRadius: '10px',
    fontSize: '0.75rem',
    fontWeight: 'bold'
  },
  etiquetaRechazado: {
    marginLeft: '0.5rem',
    padding: '0.1rem 0.5rem',
    backgroundColor: '#fde2e2',
    color: '#c0392b',
    borderRadius: '10px',
    fontSize: '0.75rem',
    fontWeight: 'bold'
  },
  container: {
    padding: '2rem',
    fontFamily: 'sans-serif',
    maxWidth: '700px',
    margin: '0 auto'
  },
  titulo: {
    fontSize: '1.8rem',
    color: 'var(--rt-tinta)',
    marginBottom: '1.5rem'
  },
  lista: {
    display: 'flex',
    flexDirection: 'column',
    gap: '1rem'
  },
  card: {
    backgroundColor: 'white',
    borderRadius: '8px',
    padding: '1.2rem 1.5rem',
    boxShadow: '0 2px 8px rgba(0,0,0,0.08)'
  },
  cardHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  propiedadTitulo: {
    margin: 0,
    color: 'var(--rt-tinta)',
    fontSize: '1.1rem'
  },
  badge: {
    padding: '0.3rem 0.7rem',
    borderRadius: '20px',
    color: 'white',
    fontSize: '0.75rem',
    fontWeight: 'bold',
    textTransform: 'capitalize'
  },
  fechas: {
    color: '#888',
    fontSize: '0.9rem',
    margin: '0.4rem 0 0.8rem 0'
  },
  detalleContrato: {
    borderTop: '1px solid #eee',
    paddingTop: '0.8rem',
    marginTop: '0.5rem'
  },
  lineaDetalle: {
    fontSize: '0.9rem',
    color: '#555',
    margin: '0.2rem 0'
  },
  historialPagos: {
    backgroundColor: '#f9f9f9',
    borderRadius: '6px',
    padding: '0.6rem 0.8rem',
    margin: '0.6rem 0'
  },
  itemPago: {
    fontSize: '0.8rem',
    color: '#555',
    margin: '0.2rem 0'
  },
  linkComprobante: {
    color: 'var(--rt-tinta)',
    fontWeight: 'bold',
    textDecoration: 'underline'
  },
  formPago: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '0.5rem',
    marginTop: '0.8rem'
  },
  inputPago: {
    padding: '0.5rem 0.7rem',
    borderRadius: '4px',
    border: '1px solid #ddd',
    fontSize: '0.85rem',
    flex: '1 1 140px'
  },
  avisoCancelado: {
    color: 'var(--rt-rojo)',
    fontSize: '0.85rem',
    fontWeight: 'bold',
    marginTop: '0.5rem'
  },
  bloqueCalificacion: {
    marginTop: '0.5rem',
    borderTop: '1px solid #eee',
    paddingTop: '0.8rem'
  },
  calificacionRecibida: {
    fontSize: '0.85rem',
    color: '#555',
    backgroundColor: '#f9f9f9',
    padding: '0.6rem 0.8rem',
    borderRadius: '6px',
    margin: '0.5rem 0'
  },
  calificacionEnviada: {
    fontSize: '0.85rem',
    color: 'var(--rt-verde)',
    margin: '0.5rem 0'
  },
  formCalificar: {
    marginTop: '0.6rem',
    display: 'flex',
    flexDirection: 'column',
    gap: '0.6rem'
  },
  tituloCalificar: {
    fontSize: '0.85rem',
    color: '#555',
    margin: 0,
    fontWeight: 'bold'
  },
  estrellas: {
    display: 'flex',
    gap: '0.3rem'
  },
  botonEstrella: {
    background: 'none',
    border: 'none',
    fontSize: '1.6rem',
    color: '#ffc107',
    cursor: 'pointer',
    padding: 0,
    lineHeight: 1
  },
  textareaCalificar: {
    padding: '0.6rem 0.8rem',
    borderRadius: '4px',
    border: '1px solid #ddd',
    fontSize: '0.85rem',
    minHeight: '60px',
    resize: 'vertical'
  },
  error: {
    backgroundColor: '#ffe0e0',
    color: 'var(--rt-rojo)',
    padding: '0.8rem',
    borderRadius: '4px',
    textAlign: 'center',
    marginBottom: '1rem',
    fontSize: '0.9rem'
  },
  exito: {
    backgroundColor: '#e0ffe0',
    color: 'var(--rt-verde)',
    padding: '0.8rem',
    borderRadius: '4px',
    textAlign: 'center',
    marginBottom: '1rem',
    fontSize: '0.9rem'
  },
  mensaje: {
    padding: '2rem',
    textAlign: 'center',
    color: '#888'
  }
}

export default MisReservas