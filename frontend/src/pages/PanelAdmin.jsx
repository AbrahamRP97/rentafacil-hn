import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { getPropiedades, getReservas, getContratos, getPagos, createPropiedad,
  getImagenes, uploadImagen, deleteImagen, setImagenPortada, getMiPerfilComo,
  aprobarReserva, updateReserva, enviarMensaje, cancelarContrato, createUbicacion,
  createCalificacion, updatePropiedad, updateUbicacion, deletePropiedad, resolverPagoEfectivo } from '../services/api'
import { formatoL } from '../utils/comisiones'
import { validarImagenes, fallosDeSubida, avisoImagenesFallidas } from '../utils/archivos'
import SimuladorPrecios from '../components/SimuladorPrecios'
import SelectorUbicacion from '../components/SelectorUbicacion'

function PanelAdmin() {
  const { usuario } = useAuth()

  const [propietarioActual, setPropietarioActual] = useState(null)
  const [cargandoPropietario, setCargandoPropietario] = useState(true)

  const [propiedades, setPropiedades] = useState([])
  const [reservas, setReservas] = useState([])
  const [contratos, setContratos] = useState([])
  const [pagos, setPagos] = useState([])

  const [propiedadesPropias, setPropiedadesPropias] = useState([])
  const [reservasPendientes, setReservasPendientes] = useState([])
  const [contratosPropios, setContratosPropios] = useState([])
  const [pagosPropios, setPagosPropios] = useState([])
  const [depositoPorReserva, setDepositoPorReserva] = useState({})
  const [checkinPorReserva, setCheckinPorReserva] = useState({})
  const [reservaProcesandoId, setReservaProcesandoId] = useState(null)
  const [contratoProcesandoId, setContratoProcesandoId] = useState(null)
  const [mostrarHistorialPagos, setMostrarHistorialPagos] = useState(false)
  const [mostrarContratos, setMostrarContratos] = useState(false)
  const [contratoACalificar, setContratoACalificar] = useState(null)
  const [puntuacionCalificar, setPuntuacionCalificar] = useState(0)
  const [comentarioCalificar, setComentarioCalificar] = useState('')
  const [enviandoCalificacion, setEnviandoCalificacion] = useState(false)

  const [loading, setLoading] = useState(true)
  const [mostrarFormulario, setMostrarFormulario] = useState(false)
  const [imagenes, setImagenes] = useState([])
  const [propiedadSeleccionada, setPropiedadSeleccionada] = useState(null)
  const [archivosImagen, setArchivosImagen] = useState([])
  const [esPortada, setEsPortada] = useState(false)
  const [mostrarImagenes, setMostrarImagenes] = useState(false)
  const [subiendoImagen, setSubiendoImagen] = useState(false)
  // Se muestran junto a cada selector: el error general queda arriba de la página, tapado por el modal
  const [errorAgregarImagenes, setErrorAgregarImagenes] = useState(null)
  const [errorFotosNuevas, setErrorFotosNuevas] = useState(null)
  const [propiedadCreada, setPropiedadCreada] = useState(false)
  const [creandoPropiedad, setCreandoPropiedad] = useState(false)
  const [avisoImagenes, setAvisoImagenes] = useState(null)
  const [propiedadAEliminar, setPropiedadAEliminar] = useState(null)
  const [procesandoPago, setProcesandoPago] = useState(null)
  const [pagoARechazar, setPagoARechazar] = useState(null)
  const [notaRechazoPago, setNotaRechazoPago] = useState('')
  const [eliminando, setEliminando] = useState(false)
  const [errorEliminar, setErrorEliminar] = useState(null)

  // Edición de una propiedad ya publicada
  const [propiedadEditando, setPropiedadEditando] = useState(null)
  const [formEdicion, setFormEdicion] = useState({})
  const [guardandoEdicion, setGuardandoEdicion] = useState(false)
  const [errorEdicion, setErrorEdicion] = useState(null)
  const [mensajeExito, setMensajeExito] = useState(null)
  const [error, setError] = useState(null)
  const [form, setForm] = useState({
    titulo: '',
    descripcion: '',
    precio_mensual: '',
    habitaciones: '',
    banos: '',
    metros_cuadrados: '',
    tipo: 'apartamento',
    estado: 'disponible',
    acepta_estadias_cortas: true,
    estancia_minima_noches: '1',
    departamento: '',
    municipio: '',
    direccion: ''
  })

  // Pin de ubicación que el propietario coloca en el mapa al crear una propiedad
  const [coordenadas, setCoordenadas] = useState({ latitud: null, longitud: null })
  const [faltaPin, setFaltaPin] = useState(false)

  const [imagenesNuevas, setImagenesNuevas] = useState([])

  useEffect(() => {
    if (!usuario) return
    getMiPerfilComo('anfitrion')
      .then(perfil => {
        setPropietarioActual(perfil)
        setCargandoPropietario(false)
      })
      .catch(() => {
        setPropietarioActual(null)
        setCargandoPropietario(false)
      })
  }, [usuario])

  const cargarDatos = () => {
    Promise.all([
      getPropiedades(),
      getReservas(),
      getContratos(),
      getPagos()
    ]).then(([resPropiedades, resReservas, resContratos, resPagos]) => {
      setPropiedades(resPropiedades.data)
      setReservas(resReservas.data)
      setContratos(resContratos.data)
      setPagos(resPagos.data)
      setLoading(false)
    }).catch(() => setLoading(false))
  }

  // Cruza propiedades -> reservas -> contratos -> pagos, todo filtrado
  // al propietario que inició sesión
  useEffect(() => {
    if (!propietarioActual) {
      setPropiedadesPropias([])
      setContratosPropios([])
      setPagosPropios([])
      return
    }

    const propias = propiedades.filter(propiedad => propiedad.id_propietario === propietarioActual.id_propietario)
    setPropiedadesPropias(propias)

    const idsPropiedades = propias.map(propiedad => propiedad.id_propiedad)
    const reservasPropias = reservas.filter(reserva => idsPropiedades.includes(reserva.id_propiedad))

    setReservasPendientes(reservasPropias.filter(reserva => reserva.estado === 'pendiente'))

    const idsReservas = reservasPropias.map(reserva => reserva.id_reserva)
    const contratosDePropias = contratos.filter(contrato => idsReservas.includes(contrato.id_reserva))
    setContratosPropios(contratosDePropias)

    const idsContratos = contratosDePropias.map(contrato => contrato.id_contrato)
    setPagosPropios(pagos.filter(pago => idsContratos.includes(pago.id_contrato)))
  }, [propiedades, reservas, contratos, pagos, propietarioActual])

  const contratosConDetalle = contratosPropios.map(contrato => {
    const reservaRelacionada = reservas.find(reserva => reserva.id_reserva === contrato.id_reserva)
    return { ...contrato, reserva: reservaRelacionada }
  })

  const pagosConDetalle = pagosPropios.map(pago => {
    const contratoRelacionado = contratosConDetalle.find(contrato => contrato.id_contrato === pago.id_contrato)
    return { ...pago, contrato: contratoRelacionado }
  }).sort((a, b) => new Date(b.fecha_pago) - new Date(a.fecha_pago))

  const pagosEfectivoPendientes = pagosConDetalle.filter(
    pago => pago.metodo_pago === 'efectivo' && pago.estado === 'pendiente'
  )
  const pagosCompletados = pagosConDetalle.filter(pago => pago.estado === 'completado')

  // Saldo con RenTuani: transferencia/efectivo -> el propietario cobró y debe las comisiones;
  // tarjeta -> RenTuani cobró y le debe al propietario (monto - su comisión)
  const pagosPorLiquidar = pagosCompletados.filter(
    pago => !pago.liquidado && (Number(pago.comision_inquilino) > 0 || Number(pago.comision_propietario) > 0)
  )
  const debeARentaFacil = pagosPorLiquidar
    .filter(pago => pago.metodo_pago !== 'tarjeta')
    .reduce((suma, pago) => suma + Number(pago.comision_inquilino) + Number(pago.comision_propietario), 0)
  const rentaFacilLeDebe = pagosPorLiquidar
    .filter(pago => pago.metodo_pago === 'tarjeta')
    .reduce((suma, pago) => suma + Number(pago.monto) - Number(pago.comision_propietario), 0)

  const cargarImagenes = async (id_propiedad) => {
    try {
      const res = await getImagenes(id_propiedad)
      setImagenes(res.data)
    } catch {
      setImagenes([])
    }
  }

  const handleVerImagenes = (propiedad) => {
    setPropiedadSeleccionada(propiedad)
    setErrorAgregarImagenes(null)
    setMostrarImagenes(true)
    void cargarImagenes(propiedad.id_propiedad)
  }

  // Si alguna no sirve no se guarda ninguna del lote, así el botón nunca sube un archivo inválido
  const handleSeleccionarImagenesAgregar = (e) => {
    const files = Array.from(e.target.files)
    const errorArchivos = validarImagenes(files)
    setErrorAgregarImagenes(errorArchivos)
    if (errorArchivos) e.target.value = ''
    setArchivosImagen(errorArchivos ? [] : files)
  }

  const handleAgregarImagenes = async () => {
    if (archivosImagen.length === 0) {
      setErrorAgregarImagenes('Selecciona al menos un archivo de imagen')
      return
    }
    setSubiendoImagen(true)
    setErrorAgregarImagenes(null)
    try {
      await Promise.all(
        archivosImagen.map((file, index) => {
          const formData = new FormData()
          formData.append('imagen', file)
          formData.append('id_propiedad', propiedadSeleccionada.id_propiedad)
          formData.append('es_portada', index === 0 ? esPortada : false)
          return uploadImagen(formData)
        })
      )
      setArchivosImagen([])
      setEsPortada(false)
      void cargarImagenes(propiedadSeleccionada.id_propiedad)
    } catch (err) {
      setErrorAgregarImagenes(err.response?.data?.error || 'Error al subir una o más imágenes')
    } finally {
      setSubiendoImagen(false)
    }
  }

  const handleResolverPagoEfectivo = async (pago, aceptar, nota = null) => {
    setProcesandoPago(pago.id_pago)
    setError(null)
    try {
      await resolverPagoEfectivo({ id_pago: pago.id_pago, aceptar, nota })

      const reserva = pago.contrato?.reserva
      if (reserva) {
        const contenido = aceptar
          ? `✅ El propietario confirmó tu pago en efectivo de L. ${Number.parseFloat(pago.monto).toFixed(2)} por "${reserva.PROPIEDADES?.titulo}". Ya puedes ver tu recibo en "Mis reservas".`
          : `❌ El propietario indicó que NO recibió tu pago en efectivo de L. ${Number.parseFloat(pago.monto).toFixed(2)} por "${reserva.PROPIEDADES?.titulo}".${nota ? ` Motivo: ${nota}` : ''}`
        await enviarMensaje({
          id_propiedad: reserva.id_propiedad,
          id_propietario: reserva.PROPIEDADES?.id_propietario,
          id_inquilino: reserva.id_inquilino,
          remitente: 'propietario',
          contenido
        }).catch(() => {})
      }

      setPagoARechazar(null)
      setNotaRechazoPago('')
      setMensajeExito(aceptar ? 'Pago en efectivo confirmado' : 'Pago en efectivo rechazado')
      setTimeout(() => setMensajeExito(null), 4000)
      cargarDatos()
    } catch (err) {
      setError(err.response?.data?.error || 'No se pudo resolver el pago. Intenta de nuevo.')
    } finally {
      setProcesandoPago(null)
    }
  }

  const handleConfirmarEliminarPropiedad = async () => {
    if (!propiedadAEliminar) return
    setEliminando(true)
    setErrorEliminar(null)
    try {
      const res = await deletePropiedad(propiedadAEliminar.id_propiedad)
      setPropiedadAEliminar(null)
      setMensajeExito(res.data?.accion === 'archivada'
        ? 'Propiedad archivada: ya no aparece en el sitio y tu historial se conserva'
        : 'Propiedad eliminada correctamente')
      setTimeout(() => setMensajeExito(null), 4000)
      cargarDatos()
    } catch (e) {
      setErrorEliminar(e.response?.data?.error || 'No se pudo eliminar la propiedad')
    } finally {
      setEliminando(false)
    }
  }

  const handleEliminarImagen = async (id_imagen) => {
    try {
      await deleteImagen(id_imagen)
      void cargarImagenes(propiedadSeleccionada.id_propiedad)
    } catch {
      setError('Error al eliminar la imagen')
    }
  }

  const handleMarcarPortada = async (id_imagen) => {
    try {
      await setImagenPortada(id_imagen)
      void cargarImagenes(propiedadSeleccionada.id_propiedad)
    } catch {
      setError('Error al marcar la imagen como portada')
    }
  }

  const handleSeleccionarImagenesNuevas = (e) => {
    const files = Array.from(e.target.files)
    if (files.length === 0) return

    // Se comprueban al elegirlas: se suben después de crear la propiedad, y ahí ya sería tarde
    const errorArchivos = validarImagenes(files)
    setErrorFotosNuevas(errorArchivos)
    if (errorArchivos) {
      e.target.value = ''
      return
    }

    const nuevas = files.map((file, index) => ({
      file,
      previewUrl: URL.createObjectURL(file),
      es_portada: imagenesNuevas.length === 0 && index === 0
    }))

    setImagenesNuevas([...imagenesNuevas, ...nuevas])
    e.target.value = ''
  }

  const handleQuitarImagenNueva = (index) => {
    URL.revokeObjectURL(imagenesNuevas[index].previewUrl)
    setImagenesNuevas(imagenesNuevas.filter((_, i) => i !== index))
  }

  const handleMarcarPortadaNueva = (index) => {
    setImagenesNuevas(imagenesNuevas.map((img, i) => ({
      ...img,
      es_portada: i === index
    })))
  }

  useEffect(() => {
    cargarDatos()
  }, [])

  const handleAprobarReserva = async (id_reserva) => {
    setReservaProcesandoId(id_reserva)
    setError(null)
    try {
      const deposito = depositoPorReserva[id_reserva]
      const instrucciones = checkinPorReserva[id_reserva]
      await aprobarReserva({
        id_reserva,
        deposito: deposito ? Number.parseFloat(deposito) : null,
        instrucciones_checkin: instrucciones || null
      })

      const reserva = reservasPendientes.find(reservaPendiente => reservaPendiente.id_reserva === id_reserva)
      if (reserva) {
        let contenido = `✅ Tu solicitud de reserva para "${reserva.PROPIEDADES?.titulo}" (${reserva.fecha_inicio} al ${reserva.fecha_fin}) fue aprobada. Ya puedes revisar y firmar tu contrato digital en "Mis reservas".`
        if (instrucciones) {
          contenido += `\n\n📋 Instrucciones de check-in:\n${instrucciones}`
        }
        await enviarMensaje({
          id_propiedad: reserva.id_propiedad,
          id_propietario: reserva.PROPIEDADES?.id_propietario,
          id_inquilino: reserva.id_inquilino,
          remitente: 'propietario',
          contenido
        }).catch(() => {})
      }

      cargarDatos()
    } catch (err) {
      setError('Error al aprobar la reserva. Verifica el depósito o intenta de nuevo.')
    } finally {
      setReservaProcesandoId(null)
    }
  }

  const handleRechazarReserva = async (id_reserva) => {
    setReservaProcesandoId(id_reserva)
    setError(null)
    try {
      await updateReserva(id_reserva, { estado: 'rechazada' })

      const reserva = reservasPendientes.find(reservaPendiente => reservaPendiente.id_reserva === id_reserva)
      if (reserva) {
        await enviarMensaje({
          id_propiedad: reserva.id_propiedad,
          id_propietario: reserva.PROPIEDADES?.id_propietario,
          id_inquilino: reserva.id_inquilino,
          remitente: 'propietario',
          contenido: `❌ Tu solicitud de reserva para "${reserva.PROPIEDADES?.titulo}" (${reserva.fecha_inicio} al ${reserva.fecha_fin}) fue rechazada.`
        }).catch(() => {})
      }

      cargarDatos()
    } catch (err) {
      setError('Error al rechazar la reserva. Intenta de nuevo.')
    } finally {
      setReservaProcesandoId(null)
    }
  }

  const handleCancelarContrato = async (id_contrato) => {
    setContratoProcesandoId(id_contrato)
    setError(null)
    try {
      await cancelarContrato({ id_contrato })

      const contrato = contratosConDetalle.find(contratoConDetalle => contratoConDetalle.id_contrato === id_contrato)
      if (contrato?.reserva) {
        await enviarMensaje({
          id_propiedad: contrato.reserva.id_propiedad,
          id_propietario: contrato.reserva.PROPIEDADES?.id_propietario,
          id_inquilino: contrato.reserva.id_inquilino,
          remitente: 'propietario',
          contenido: `⚠️ El contrato de "${contrato.reserva.PROPIEDADES?.titulo}" fue cancelado por el propietario.`
        }).catch(() => {})
      }

      cargarDatos()
    } catch (err) {
      setError('Error al cancelar el contrato. Intenta de nuevo.')
    } finally {
      setContratoProcesandoId(null)
    }
  }

  const handleAbrirCalificar = (id_contrato) => {
    setContratoACalificar(id_contrato)
    setPuntuacionCalificar(0)
    setComentarioCalificar('')
  }

  const handleEnviarCalificacion = async () => {
    if (!puntuacionCalificar) {
      setError('Selecciona una puntuación antes de enviar')
      return
    }
    setEnviandoCalificacion(true)
    setError(null)
    try {
      await createCalificacion({
        id_contrato: contratoACalificar,
        tipo_autor: 'propietario',
        puntuacion: puntuacionCalificar,
        comentario: comentarioCalificar || null
      })
      setContratoACalificar(null)
      cargarDatos()
    } catch (err) {
      setError('Error al enviar la calificación. Intenta de nuevo.')
    } finally {
      setEnviandoCalificacion(false)
    }
  }

  const handleAbrirEditar = (propiedad) => {
    setErrorEdicion(null)
    setPropiedadEditando(propiedad)
    setFormEdicion({
      titulo: propiedad.titulo || '',
      descripcion: propiedad.descripcion || '',
      tipo: propiedad.tipo || 'apartamento',
      precio_mensual: String(propiedad.precio_mensual ?? ''),
      habitaciones: String(propiedad.habitaciones ?? ''),
      banos: String(propiedad.banos ?? ''),
      metros_cuadrados: propiedad.metros_cuadrados != null ? String(propiedad.metros_cuadrados) : '',
      acepta_estadias_cortas: propiedad.acepta_estadias_cortas !== false,
      estancia_minima_noches: String(propiedad.estancia_minima_noches ?? 1),
      departamento: propiedad.UBICACIONES?.departamento || '',
      municipio: propiedad.UBICACIONES?.municipio || '',
      direccion: propiedad.UBICACIONES?.direccion || '',
      latitud: propiedad.UBICACIONES?.latitud ?? null,
      longitud: propiedad.UBICACIONES?.longitud ?? null
    })
  }

  const handleCambioEdicion = (e) => {
    setFormEdicion({ ...formEdicion, [e.target.name]: e.target.value })
  }

  const handleGuardarEdicion = async () => {
    setErrorEdicion(null)

    const precio = Number.parseFloat(formEdicion.precio_mensual)
    const estanciaMinima = Number.parseInt(formEdicion.estancia_minima_noches)

    if (!formEdicion.titulo.trim()) {
      setErrorEdicion('El título es obligatorio')
      return
    }
    if (!precio || precio <= 0) {
      setErrorEdicion('La renta mensual debe ser mayor que cero')
      return
    }
    if (!estanciaMinima || estanciaMinima < 1) {
      setErrorEdicion('La estancia mínima debe ser de al menos 1 noche')
      return
    }
    if (!formEdicion.departamento.trim() || !formEdicion.municipio.trim() || !formEdicion.direccion.trim()) {
      setErrorEdicion('El departamento, el municipio y la dirección son obligatorios')
      return
    }

    setGuardandoEdicion(true)
    try {
      // Ubicación: solo se toca si el propietario cambió la dirección o el pin
      const ubicacionActual = propiedadEditando.UBICACIONES || {}
      const num = (valor) => (valor === null || valor === undefined || valor === '' ? null : Number(valor))
      const datosUbicacion = {
        departamento: formEdicion.departamento.trim(),
        municipio: formEdicion.municipio.trim(),
        direccion: formEdicion.direccion.trim(),
        latitud: num(formEdicion.latitud),
        longitud: num(formEdicion.longitud)
      }
      const cambioUbicacion =
        datosUbicacion.departamento !== (ubicacionActual.departamento || '') ||
        datosUbicacion.municipio !== (ubicacionActual.municipio || '') ||
        datosUbicacion.direccion !== (ubicacionActual.direccion || '') ||
        datosUbicacion.latitud !== num(ubicacionActual.latitud) ||
        datosUbicacion.longitud !== num(ubicacionActual.longitud)

      let idUbicacion = propiedadEditando.id_ubicacion
      if (cambioUbicacion) {
        // Si otra propiedad comparte esta misma ubicación (datos antiguos), no se modifica:
        // se crea una ubicación nueva para esta propiedad y se vincula a ella.
        const compartida = propiedades.filter(propiedad => propiedad.id_ubicacion === idUbicacion).length > 1
        if (compartida || !idUbicacion) {
          const resNueva = await createUbicacion(datosUbicacion)
          idUbicacion = resNueva.data.id_ubicacion
        } else {
          await updateUbicacion(idUbicacion, datosUbicacion)
        }
      }

      await updatePropiedad(propiedadEditando.id_propiedad, {
        id_ubicacion: idUbicacion,
        titulo: formEdicion.titulo.trim(),
        descripcion: formEdicion.descripcion,
        tipo: formEdicion.tipo,
        precio_mensual: precio,
        habitaciones: Number.parseInt(formEdicion.habitaciones) || 1,
        banos: Number.parseInt(formEdicion.banos) || 1,
        metros_cuadrados: Number.parseFloat(formEdicion.metros_cuadrados) || null,
        acepta_estadias_cortas: formEdicion.acepta_estadias_cortas,
        estancia_minima_noches: estanciaMinima
      })
      setPropiedadEditando(null)
      setMensajeExito('Propiedad actualizada correctamente')
      cargarDatos()
      setTimeout(() => setMensajeExito(null), 3000)
    } catch (err) {
      setErrorEdicion('Error al guardar los cambios. Intenta de nuevo.')
    } finally {
      setGuardandoEdicion(false)
    }
  }

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value })
  }

  // Crea la ubicación y luego la propiedad, y devuelve el id de la propiedad
  const crearPropiedadConUbicacion = async (estanciaMinima) => {
    const resUbicacion = await createUbicacion({
      departamento: form.departamento,
      municipio: form.municipio,
      direccion: form.direccion,
      latitud: coordenadas.latitud,
      longitud: coordenadas.longitud
    })

    const { departamento, municipio, direccion, ...datosPropiedad } = form

    const res = await createPropiedad({
      ...datosPropiedad,
      precio_mensual:   Number.parseFloat(form.precio_mensual),
      habitaciones:     Number.parseInt(form.habitaciones),
      banos:            Number.parseInt(form.banos),
      metros_cuadrados: Number.parseFloat(form.metros_cuadrados),
      acepta_estadias_cortas: form.acepta_estadias_cortas,
      estancia_minima_noches: estanciaMinima,
      id_propietario:   propietarioActual.id_propietario,
      id_ubicacion:     resUbicacion.data.id_ubicacion
    })
    return res.data.id_propiedad
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError(null)

    if (!propietarioActual) {
      setError('No se pudo identificar tu perfil de propietario. Intenta cerrar sesión y volver a entrar.')
      return
    }

    if (!form.titulo || !form.precio_mensual || !form.departamento || !form.municipio || !form.direccion) {
      setError('Por favor completa todos los campos obligatorios')
      return
    }

    const estanciaMinima = Number.parseInt(form.estancia_minima_noches)
    if (!estanciaMinima || estanciaMinima < 1) {
      setError('La estancia mínima debe ser de al menos 1 noche')
      return
    }

    if (coordenadas.latitud === null || coordenadas.longitud === null) {
      setFaltaPin(true)
      setError('Coloca el pin de la propiedad en el mapa antes de guardar')
      return
    }

    setCreandoPropiedad(true)
    setAvisoImagenes(null)

    const idNuevaPropiedad = await crearPropiedadConUbicacion(estanciaMinima).catch(() => null)
    if (!idNuevaPropiedad) {
      setError('Error al crear la propiedad. Verifica los datos e intenta de nuevo.')
      setCreandoPropiedad(false)
      return
    }

    // La propiedad ya existe: si falla una imagen se avisa, pero el formulario se vacía igual para no
    // crearla otra vez. allSettled espera a todas, así una que falle no oculta las demás
    const resultados = await Promise.allSettled(
      imagenesNuevas.map(img => {
        const formData = new FormData()
        formData.append('imagen', img.file)
        formData.append('id_propiedad', idNuevaPropiedad)
        formData.append('es_portada', img.es_portada)
        return uploadImagen(formData)
      })
    )
    setAvisoImagenes(avisoImagenesFallidas(fallosDeSubida(imagenesNuevas.map(img => img.file), resultados)))

    setPropiedadCreada(true)
    setMostrarFormulario(false)
    setForm({
      titulo: '', descripcion: '', precio_mensual: '',
      habitaciones: '', banos: '', metros_cuadrados: '',
      tipo: 'apartamento', estado: 'disponible',
      acepta_estadias_cortas: true, estancia_minima_noches: '1',
      departamento: '', municipio: '', direccion: ''
    })
    setCoordenadas({ latitud: null, longitud: null })
    setFaltaPin(false)
    imagenesNuevas.forEach(img => URL.revokeObjectURL(img.previewUrl))
    setImagenesNuevas([])
    setCreandoPropiedad(false)
    cargarDatos()
    setTimeout(() => setPropiedadCreada(false), 3000)
  }

  if (loading || cargandoPropietario) return <p style={styles.mensaje}>Cargando panel...</p>

  return (
    <div style={styles.container}>
      <h2 style={styles.titulo}>Panel de Administración</h2>
      <p style={styles.subtitulo}>
        Bienvenido, {propietarioActual ? `${propietarioActual.nombre} ${propietarioActual.apellido}` : 'anfitrión'}.
        Aquí puedes gestionar tus propiedades.
      </p>

      {!propietarioActual && (
        <p style={styles.error}>
          No encontramos un perfil de propietario asociado a tu cuenta. Si acabas de registrarte,
          intenta cerrar sesión y volver a entrar. Si el problema persiste, contacta soporte.
        </p>
      )}

      <div style={styles.statsGrid}>
        <div style={styles.statCard}>
          <span style={styles.statIcono}>🏠</span>
          <span style={styles.statNumero}>{propiedadesPropias.length}</span>
          <span style={styles.statLabel}>Mis propiedades</span>
        </div>
        <div style={styles.statCard}>
          <span style={styles.statIcono}>📄</span>
          <span style={styles.statNumero}>{contratosConDetalle.filter(contrato => contrato.estado === 'activo').length}</span>
          <span style={styles.statLabel}>Mis contratos activos</span>
        </div>
        <div style={styles.statCard}>
          <span style={styles.statIcono}>💰</span>
          <span style={styles.statNumero}>{pagosPropios.filter(pago => pago.estado === 'completado').length}</span>
          <span style={styles.statLabel}>Mis pagos</span>
        </div>
      </div>

      {propiedadCreada && <p style={styles.exito}>✅ Propiedad creada exitosamente</p>}
      {avisoImagenes && <p style={styles.avisoEdicion}>{avisoImagenes}</p>}
      {mensajeExito && <p style={styles.exito}>✅ {mensajeExito}</p>}
      {error && <p style={styles.error}>{error}</p>}

      {reservasPendientes.length > 0 && (
        <div style={styles.seccion}>
          <h3 style={styles.seccionTitulo}>Solicitudes de reserva pendientes</h3>
          <table style={styles.tabla}>
            <thead>
              <tr>
                <th style={styles.th}>Propiedad</th>
                <th style={styles.th}>Inquilino</th>
                <th style={styles.th}>Del</th>
                <th style={styles.th}>Al</th>
                <th style={styles.th}>Depósito (L.)</th>
                <th style={styles.th}>Instrucciones check-in</th>
                <th style={styles.th}>Acción</th>
              </tr>
            </thead>
            <tbody>
              {reservasPendientes.map(reserva => (
                <tr key={reserva.id_reserva} style={styles.tr}>
                  <td style={styles.td}>{reserva.PROPIEDADES?.titulo}</td>
                  <td style={styles.td}>{reserva.INQUILINOS?.nombre} {reserva.INQUILINOS?.apellido}</td>
                  <td style={styles.td}>{reserva.fecha_inicio}</td>
                  <td style={styles.td}>{reserva.fecha_fin}</td>
                  <td style={styles.td}>
                    <input
                      type="number"
                      placeholder="Opcional"
                      value={depositoPorReserva[reserva.id_reserva] || ''}
                      onChange={(e) => setDepositoPorReserva({
                        ...depositoPorReserva,
                        [reserva.id_reserva]: e.target.value
                      })}
                      style={styles.inputDeposito}
                    />
                  </td>
                  <td style={styles.td}>
                    <textarea
                      placeholder="Ej: código de la puerta, hora de llegada, contacto..."
                      value={checkinPorReserva[reserva.id_reserva] || ''}
                      onChange={(e) => setCheckinPorReserva({
                        ...checkinPorReserva,
                        [reserva.id_reserva]: e.target.value
                      })}
                      style={styles.textareaCheckin}
                    />
                  </td>
                  <td style={styles.td}>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button
                        onClick={() => handleAprobarReserva(reserva.id_reserva)}
                        className="btn btn-exito btn-sm"
                        disabled={reservaProcesandoId === reserva.id_reserva}
                      >
                        {reservaProcesandoId === reserva.id_reserva ? '...' : 'Aprobar'}
                      </button>
                      <button
                        onClick={() => handleRechazarReserva(reserva.id_reserva)}
                        className="btn btn-peligro btn-sm"
                        disabled={reservaProcesandoId === reserva.id_reserva}
                      >
                        Rechazar
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {contratosConDetalle.length > 0 && (
        <div style={styles.seccion}>
          <button
            type="button"
            style={{ ...styles.resumenPagosHeader, ...styles.encabezadoBoton }}
            aria-expanded={mostrarContratos}
            onClick={() => setMostrarContratos(!mostrarContratos)}
          >
            <div>
              <h3 style={{ ...styles.seccionTitulo, margin: 0 }}>Mis contratos</h3>
              <p style={styles.resumenPagosTexto}>
                {contratosConDetalle.filter(contrato => contrato.estado === 'activo').length} activo(s) de {contratosConDetalle.length} en total
              </p>
            </div>
            <span style={styles.flechaToggle}>{mostrarContratos ? '▲' : '▼'}</span>
          </button>

          {mostrarContratos && (
            <table style={{ ...styles.tabla, marginTop: '1rem' }}>
              <thead>
                <tr>
                  <th style={styles.th}>Propiedad</th>
                  <th style={styles.th}>Inquilino</th>
                  <th style={styles.th}>Del</th>
                  <th style={styles.th}>Al</th>
                  <th style={styles.th}>Monto</th>
                  <th style={styles.th}>Depósito</th>
                  <th style={styles.th}>Estado</th>
                  <th style={styles.th}>Acción</th>
                </tr>
              </thead>
              <tbody>
                {contratosConDetalle.map(contrato => (
                  <tr key={contrato.id_contrato} style={styles.tr}>
                    <td style={styles.td}>{contrato.reserva?.PROPIEDADES?.titulo}</td>
                    <td style={styles.td}>{contrato.reserva?.INQUILINOS?.nombre} {contrato.reserva?.INQUILINOS?.apellido}</td>
                    <td style={styles.td}>{contrato.fecha_inicio}</td>
                    <td style={styles.td}>{contrato.fecha_fin}</td>
                    <td style={styles.td}>
                      {contrato.monto_total != null ? `L. ${contrato.monto_total}` : `L. ${contrato.monto_mensual} / mes`}
                    </td>
                    <td style={styles.td}>L. {contrato.deposito}</td>
                    <td style={styles.td}>
                      <span style={{
                        ...styles.badge,
                        backgroundColor: contrato.estado === 'activo' ? 'var(--rt-verde)' : contrato.estado === 'cancelado' ? 'var(--rt-rojo)' : '#ffc107',
                        color: contrato.estado === 'activo' || contrato.estado === 'cancelado' ? 'white' : '#4a3a00'
                      }}>
                        {contrato.estado}
                      </span>
                    </td>
                    <td style={styles.td}>
                      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <Link to={`/contrato/${contrato.id_contrato}`} className="btn btn-secundario btn-sm">
                          Ver contrato
                        </Link>
                        {contrato.estado === 'activo' && (
                          <button
                            onClick={() => handleCancelarContrato(contrato.id_contrato)}
                            className="btn btn-peligro btn-sm"
                            disabled={contratoProcesandoId === contrato.id_contrato}
                          >
                            {contratoProcesandoId === contrato.id_contrato ? '...' : 'Cancelar'}
                          </button>
                        )}
                        {contrato.estado === 'cancelado' && (
                          contrato.CALIFICACIONES?.find(cal => cal.tipo_autor === 'propietario') ? (
                            <span style={styles.calificacionYaEnviada}>
                              {'★'.repeat(contrato.CALIFICACIONES.find(cal => cal.tipo_autor === 'propietario').puntuacion)}
                              {'☆'.repeat(5 - contrato.CALIFICACIONES.find(cal => cal.tipo_autor === 'propietario').puntuacion)}
                            </span>
                          ) : (
                            <button
                              onClick={() => handleAbrirCalificar(contrato.id_contrato)}
                              className="btn btn-secundario btn-sm"
                            >
                              ⭐ Calificar inquilino
                            </button>
                          )
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {pagosEfectivoPendientes.length > 0 && (
        <div style={styles.seccion}>
          <h3 style={styles.seccionTitulo}>💵 Pagos en efectivo por confirmar</h3>
          <p style={styles.avisoPagos}>
            Confirma solo cuando ya tengas el dinero en la mano. El pago cuenta en tus ingresos y se genera el recibo al confirmar.
          </p>
          <table style={styles.tabla}>
            <thead>
              <tr>
                <th style={styles.th}>Propiedad</th>
                <th style={styles.th}>Inquilino</th>
                <th style={styles.th}>Monto</th>
                <th style={styles.th}>Debes recibir (total)</th>
                <th style={styles.th}>Fecha del aviso</th>
                <th style={styles.th}>Acción</th>
              </tr>
            </thead>
            <tbody>
              {pagosEfectivoPendientes.map(pago => (
                <tr key={pago.id_pago} style={styles.tr}>
                  <td style={styles.td}>{pago.contrato?.reserva?.PROPIEDADES?.titulo}</td>
                  <td style={styles.td}>{pago.contrato?.reserva?.INQUILINOS?.nombre} {pago.contrato?.reserva?.INQUILINOS?.apellido}</td>
                  <td style={styles.td}>L. {pago.monto}</td>
                  <td style={styles.td}>
                    <strong>L. {formatoL(Number(pago.monto) + Number(pago.comision_inquilino || 0))}</strong>
                    {Number(pago.comision_inquilino) > 0 && (
                      <span style={{ display: 'block', fontSize: '0.75rem', color: '#888' }}>
                        incluye L. {formatoL(pago.comision_inquilino)} de cargo de servicio
                      </span>
                    )}
                  </td>
                  <td style={styles.td}>{pago.fecha_pago}</td>
                  <td style={styles.td}>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button
                        onClick={() => handleResolverPagoEfectivo(pago, true)}
                        className="btn btn-exito btn-sm"
                        disabled={procesandoPago === pago.id_pago}
                      >
                        {procesandoPago === pago.id_pago ? '...' : 'Confirmar recibido'}
                      </button>
                      <button
                        onClick={() => { setNotaRechazoPago(''); setPagoARechazar(pago) }}
                        className="btn btn-peligro btn-sm"
                        disabled={procesandoPago === pago.id_pago}
                      >
                        No lo recibí
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pagosConDetalle.length > 0 && (
        <div style={styles.seccion}>
          <button
            type="button"
            style={{ ...styles.resumenPagosHeader, ...styles.encabezadoBoton }}
            aria-expanded={mostrarHistorialPagos}
            onClick={() => setMostrarHistorialPagos(!mostrarHistorialPagos)}
          >
            <div>
              <h3 style={{ ...styles.seccionTitulo, margin: 0 }}>Historial de pagos</h3>
              <p style={styles.resumenPagosTexto}>
                {pagosCompletados.length} pago(s) confirmado(s) · Total: L. {pagosCompletados.reduce((suma, pago) => suma + Number.parseFloat(pago.monto), 0).toFixed(2)}
              </p>
              {(debeARentaFacil > 0 || rentaFacilLeDebe > 0) && (
                <p style={styles.saldoPlataforma}>
                  Saldo con RenTuani:
                  {debeARentaFacil > 0 && <> debes <strong>L. {formatoL(debeARentaFacil)}</strong> en comisiones (transferencias y efectivo)</>}
                  {debeARentaFacil > 0 && rentaFacilLeDebe > 0 && ' ·'}
                  {rentaFacilLeDebe > 0 && <> RenTuani te debe <strong>L. {formatoL(rentaFacilLeDebe)}</strong> (pagos con tarjeta)</>}
                </p>
              )}
            </div>
            <span style={styles.flechaToggle}>{mostrarHistorialPagos ? '▲' : '▼'}</span>
          </button>

          {mostrarHistorialPagos && (
            <table style={{ ...styles.tabla, marginTop: '1rem' }}>
              <thead>
                <tr>
                  <th style={styles.th}>Propiedad</th>
                  <th style={styles.th}>Inquilino</th>
                  <th style={styles.th}>Monto</th>
                  <th style={styles.th}>Comisión / Neto</th>
                  <th style={styles.th}>Método</th>
                  <th style={styles.th}>Fecha</th>
                  <th style={styles.th}>Estado</th>
                  <th style={styles.th}>Comprobante / Recibo</th>
                </tr>
              </thead>
              <tbody>
                {pagosConDetalle.map(pago => (
                  <tr key={pago.id_pago} style={styles.tr}>
                    <td style={styles.td}>{pago.contrato?.reserva?.PROPIEDADES?.titulo}</td>
                    <td style={styles.td}>{pago.contrato?.reserva?.INQUILINOS?.nombre} {pago.contrato?.reserva?.INQUILINOS?.apellido}</td>
                    <td style={styles.td}>L. {pago.monto}</td>
                    <td style={styles.td}>
                      {pago.estado === 'completado' && Number(pago.comision_propietario) > 0 ? (
                        <>
                          <span style={{ display: 'block', color: '#c0392b' }}>− L. {formatoL(pago.comision_propietario)}</span>
                          <strong>L. {formatoL(Number(pago.monto) - Number(pago.comision_propietario))}</strong>
                        </>
                      ) : '—'}
                    </td>
                    <td style={styles.td}>{pago.metodo_pago}</td>
                    <td style={styles.td}>{pago.fecha_pago}</td>
                    <td style={styles.td}>
                      <span style={{
                        ...styles.badge,
                        backgroundColor:
                          pago.estado === 'completado' ? 'var(--rt-verde)' :
                          pago.estado === 'pendiente' ? '#ffc107' : 'var(--rt-rojo)',
                        color: pago.estado === 'pendiente' ? '#4a3a00' : 'white'
                      }}>
                        {pago.estado === 'completado' ? 'confirmado' : pago.estado === 'fallido' ? 'rechazado' : pago.estado}
                      </span>
                    </td>
                    <td style={styles.td}>
                      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                        {pago.referencia && pago.referencia.startsWith('http') && (
                          <a href={pago.referencia} target="_blank" rel="noreferrer" className="btn btn-secundario btn-sm">
                            Ver comprobante
                          </a>
                        )}
                        {pago.estado === 'completado' && (
                          <Link to={`/recibo/${pago.id_pago}`} className="btn btn-suave btn-sm">Ver recibo</Link>
                        )}
                        {!(pago.referencia && pago.referencia.startsWith('http')) && pago.estado !== 'completado' && '—'}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      <div style={styles.seccion}>
        <div style={styles.seccionHeader}>
          <h3 style={styles.seccionTitulo}>Mis propiedades</h3>
          <button
            onClick={() => { setMostrarFormulario(!mostrarFormulario); setError(null); setErrorFotosNuevas(null); setAvisoImagenes(null); setFaltaPin(false) }}
            className="btn btn-primario"
            disabled={!propietarioActual}
          >
            {mostrarFormulario ? '✕ Cancelar' : '+ Agregar propiedad'}
          </button>
        </div>

        {mostrarFormulario && (
          <div style={styles.formulario}>
            <h4 style={styles.formTitulo}>Nueva propiedad</h4>

            <div style={styles.fila}>
              <div style={styles.campo}>
                <label htmlFor="titulo" style={styles.label}>Título *</label>
                <input id="titulo" name="titulo" value={form.titulo} onChange={handleChange} placeholder="Apartamento en Tegucigalpa" style={styles.input} />
              </div>
              <div style={styles.campo}>
                <label htmlFor="tipo" style={styles.label}>Tipo *</label>
                <select id="tipo" name="tipo" value={form.tipo} onChange={handleChange} style={styles.input}>
                  <option value="apartamento">Apartamento</option>
                  <option value="casa">Casa</option>
                  <option value="local">Local comercial</option>
                  <option value="cuarto">Cuarto</option>
                </select>
              </div>
            </div>

            <div style={styles.campo}>
              <label htmlFor="descripcion" style={styles.label}>Descripción</label>
              <textarea id="descripcion" name="descripcion" value={form.descripcion} onChange={handleChange} placeholder="Descripción de la propiedad..." style={styles.textarea} />
            </div>

            <div style={styles.fila}>
              <div style={styles.campo}>
                <label htmlFor="precioMensual" style={styles.label}>Renta mensual que deseas recibir (L.) *</label>
                <input id="precioMensual" type="number" name="precio_mensual" value={form.precio_mensual} onChange={handleChange} placeholder="5000" style={styles.input} />
              </div>
              <div style={styles.campo}>
                <label htmlFor="estado" style={styles.label}>Estado *</label>
                <select id="estado" name="estado" value={form.estado} onChange={handleChange} style={styles.input}>
                  <option value="disponible">Disponible</option>
                  <option value="alquilado">Alquilado</option>
                  <option value="reservado">Reservado</option>
                </select>
              </div>
            </div>

            <div style={styles.bloqueEstadias}>
              <p style={styles.tituloEstadias}>Estadías cortas</p>
              <p style={styles.textoEstadias}>
                A partir de tu renta mensual, el sistema calcula automáticamente cuánto se cobra por estadías
                más cortas o más largas.
              </p>
              <SimuladorPrecios precioMensual={form.precio_mensual} />
              <div style={styles.fila}>
                <div style={styles.checkEstadias}>
                  <input
                    type="checkbox"
                    id="aceptaCortas"
                    checked={form.acepta_estadias_cortas}
                    onChange={(e) => setForm({ ...form, acepta_estadias_cortas: e.target.checked })}
                  />
                  <label htmlFor="aceptaCortas" style={styles.label}>Acepto estadías de menos de 28 noches</label>
                </div>
                <div style={styles.campo}>
                  <label htmlFor="estanciaMinima" style={styles.label}>Estancia mínima (noches)</label>
                  <input id="estanciaMinima" type="number" min="1" name="estancia_minima_noches" value={form.estancia_minima_noches} onChange={handleChange} style={styles.input} />
                </div>
              </div>
            </div>

            <div style={styles.fila}>
              <div style={styles.campo}>
                <label htmlFor="habitaciones" style={styles.label}>Habitaciones</label>
                <input id="habitaciones" type="number" name="habitaciones" value={form.habitaciones} onChange={handleChange} placeholder="2" style={styles.input} />
              </div>
              <div style={styles.campo}>
                <label htmlFor="banos" style={styles.label}>Baños</label>
                <input id="banos" type="number" name="banos" value={form.banos} onChange={handleChange} placeholder="1" style={styles.input} />
              </div>
              <div style={styles.campo}>
                <label htmlFor="metrosCuadrados" style={styles.label}>Metros cuadrados</label>
                <input id="metrosCuadrados" type="number" name="metros_cuadrados" value={form.metros_cuadrados} onChange={handleChange} placeholder="75" style={styles.input} />
              </div>
            </div>

            <div style={styles.fila}>
              <div style={styles.campo}>
                <label htmlFor="departamento" style={styles.label}>Departamento *</label>
                <input id="departamento" type="text" name="departamento" value={form.departamento} onChange={handleChange} placeholder="Cortés" style={styles.input} />
              </div>
              <div style={styles.campo}>
                <label htmlFor="municipio" style={styles.label}>Municipio *</label>
                <input id="municipio" type="text" name="municipio" value={form.municipio} onChange={handleChange} placeholder="San Pedro Sula" style={styles.input} />
              </div>
            </div>
            <div style={styles.campo}>
              <label htmlFor="direccion" style={styles.label}>Dirección exacta *</label>
              <input id="direccion" type="text" name="direccion" value={form.direccion} onChange={handleChange} placeholder="Colonia Trejo, calle principal, casa #12" style={styles.input} />
            </div>

            <div style={styles.campo}>
              <label style={styles.label}>Ubicación exacta en el mapa *</label>
              <SelectorUbicacion
                latitud={coordenadas.latitud}
                longitud={coordenadas.longitud}
                onChange={(nuevasCoordenadas) => { setCoordenadas(nuevasCoordenadas); setFaltaPin(false) }}
                departamento={form.departamento}
                municipio={form.municipio}
                direccion={form.direccion}
                obligatorio
              />
              {faltaPin && (
                <p style={styles.error}>Coloca el pin en el mapa para poder guardar la propiedad.</p>
              )}
            </div>

            <div style={styles.agregarImagen}>
              <h4 style={{ margin: '0 0 1rem 0', color: 'var(--rt-tinta)' }}>Imágenes de la propiedad</h4>
              <div style={styles.campo}>
                <label htmlFor="fotosNueva" style={styles.label}>Selecciona una o varias fotos (PC o móvil)</label>
                <input
                  id="fotosNueva"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={handleSeleccionarImagenesNuevas}
                  style={styles.input}
                />
                <p style={styles.notaEdicion}>JPG, PNG o WEBP. Máximo 5 MB por imagen</p>
                {errorFotosNuevas && <p style={styles.error}>{errorFotosNuevas}</p>}
              </div>

              {imagenesNuevas.length > 0 && (
                <div style={styles.gridImagenes}>
                  {imagenesNuevas.map((img, index) => (
                    <div key={index} style={styles.imagenCard}>
                      <img src={img.previewUrl} alt="Nueva propiedad" style={styles.imagen} />
                      {img.es_portada ? (
                        <span style={styles.badgePortada}>⭐ Portada</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleMarcarPortadaNueva(index)}
                          className="btn btn-secundario btn-sm"
                        >
                          Usar como portada
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleQuitarImagenNueva(index)}
                        className="btn btn-peligro btn-sm"
                      >
                        🗑️ Quitar
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button onClick={handleSubmit} className="btn btn-primario" disabled={creandoPropiedad}>
              {creandoPropiedad ? 'Guardando...' : 'Guardar propiedad'}
            </button>
          </div>
        )}

        {propiedadesPropias.length === 0 ? (
          <p style={styles.mensaje}>Todavía no has registrado ninguna propiedad.</p>
        ) : (
          <table style={styles.tabla}>
            <thead>
              <tr>
                <th style={styles.th}>ID</th>
                <th style={styles.th}>Título</th>
                <th style={styles.th}>Tipo</th>
                <th style={styles.th}>Precio/mes</th>
                <th style={styles.th}>Estado</th>
                <th style={styles.th}>Habitaciones</th>
                <th style={styles.th}>Baños</th>
                <th style={styles.th}>Imagenes</th>
              </tr>
            </thead>
            <tbody>
              {propiedadesPropias.map(propiedad => (
                <tr key={propiedad.id_propiedad} style={styles.tr}>
                  <td style={styles.td}>{propiedad.id_propiedad}</td>
                  <td style={styles.td}>{propiedad.titulo}</td>
                  <td style={styles.td}>{propiedad.tipo}</td>
                  <td style={styles.td}>L. {propiedad.precio_mensual}</td>
                  <td style={styles.td}>
                    <span style={{
                      ...styles.badge,
                      backgroundColor:
                        propiedad.estado === 'disponible' ? 'var(--rt-verde)' :
                        propiedad.estado === 'alquilado'  ? 'var(--rt-rojo)' : '#ffc107',
                      color: propiedad.estado === 'disponible' || propiedad.estado === 'alquilado' ? 'white' : '#4a3a00'
                    }}>
                      {propiedad.estado}
                    </span>
                  </td>
                  <td style={styles.td}>{propiedad.habitaciones}</td>
                  <td style={styles.td}>{propiedad.banos}</td>
                  <td style={styles.td}>
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <button
                        onClick={() => handleAbrirEditar(propiedad)}
                        className="btn btn-secundario btn-sm"
                      >
                        Editar
                      </button>
                      <button
                        onClick={() => handleVerImagenes(propiedad)}
                        className="btn btn-secundario btn-sm"
                      >
                        Gestionar Imagenes
                      </button>
                      <button
                        onClick={() => { setErrorEliminar(null); setPropiedadAEliminar(propiedad) }}
                        className="btn btn-peligro btn-sm"
                      >
                        Eliminar
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
        {pagoARechazar && (
          <div style={styles.modalOverlay}>
            <div style={{ ...styles.modal, maxWidth: '460px' }}>
              <h3 style={{ marginTop: 0, color: 'var(--rt-tinta)' }}>No recibí este pago</h3>
              <p style={{ color: '#555', lineHeight: 1.5 }}>
                El pago en efectivo de <strong>L. {pagoARechazar.monto}</strong> quedará como rechazado
                y el inquilino recibirá un aviso. Puedes indicar el motivo (opcional).
              </p>
              <textarea
                value={notaRechazoPago}
                onChange={(e) => setNotaRechazoPago(e.target.value)}
                maxLength={300}
                rows={3}
                placeholder="Ej: Aún no me ha entregado el dinero"
                style={{ width: '100%', boxSizing: 'border-box', padding: '0.6rem', borderRadius: '4px', border: '1px solid #ddd', fontFamily: 'inherit' }}
              />
              <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'flex-end', marginTop: '1.2rem' }}>
                <button
                  onClick={() => setPagoARechazar(null)}
                  className="btn btn-suave"
                  disabled={procesandoPago === pagoARechazar.id_pago}
                >
                  Volver
                </button>
                <button
                  onClick={() => handleResolverPagoEfectivo(pagoARechazar, false, notaRechazoPago.trim() || null)}
                  className="btn btn-peligro"
                  disabled={procesandoPago === pagoARechazar.id_pago}
                >
                  {procesandoPago === pagoARechazar.id_pago ? 'Enviando...' : 'Rechazar pago'}
                </button>
              </div>
            </div>
          </div>
        )}

        {propiedadAEliminar && (
          <div style={styles.modalOverlay}>
            <div style={{ ...styles.modal, maxWidth: '460px' }}>
              <h3 style={{ marginTop: 0, color: 'var(--rt-tinta)' }}>¿Eliminar esta propiedad?</h3>
              <p style={{ color: '#555', lineHeight: 1.5 }}>
                <strong>{propiedadAEliminar.titulo}</strong> dejará de aparecer en el sitio.
                Si nunca tuvo reservas se borra por completo junto con sus fotos; si ya tiene
                historial de reservas o contratos se archiva para conservar ese historial.
              </p>
              {errorEliminar && <p style={styles.error}>{errorEliminar}</p>}
              <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'flex-end', marginTop: '1.2rem' }}>
                <button
                  onClick={() => setPropiedadAEliminar(null)}
                  className="btn btn-suave"
                  disabled={eliminando}
                >
                  Cancelar
                </button>
                <button
                  onClick={handleConfirmarEliminarPropiedad}
                  className="btn btn-peligro"
                  disabled={eliminando}
                >
                  {eliminando ? 'Eliminando...' : 'Sí, eliminar'}
                </button>
              </div>
            </div>
          </div>
        )}

        {mostrarImagenes && propiedadSeleccionada && (
          <div style={styles.modalOverlay}>
            <div style={styles.modal}>
              <div style={styles.modalHeader}>
                <h3 style={styles.modalTitulo}>
                  🖼️ Imágenes — {propiedadSeleccionada.titulo}
                </h3>
                <button
                  onClick={() => { setMostrarImagenes(false); setPropiedadSeleccionada(null); setImagenes([]); setArchivosImagen([]); setErrorAgregarImagenes(null) }}
                  className="btn btn-suave btn-sm"
                >
                  ✕
                </button>
              </div>

              <div style={styles.agregarImagen}>
                <h4 style={{ margin: '0 0 1rem 0', color: 'var(--rt-tinta)' }}>Agregar imágenes</h4>
                <div style={styles.campo}>
                  <label htmlFor="fotosAgregar" style={styles.label}>Selecciona una o varias fotos (PC o móvil) *</label>
                  <input
                    id="fotosAgregar"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={handleSeleccionarImagenesAgregar}
                    style={styles.input}
                  />
                  <p style={styles.notaEdicion}>JPG, PNG o WEBP. Máximo 5 MB por imagen</p>
                  {errorAgregarImagenes && <p style={styles.error}>{errorAgregarImagenes}</p>}
                </div>
                {archivosImagen.length > 0 && (
                  <p style={{ fontSize: '0.85rem', color: '#555' }}>
                    {archivosImagen.length} archivo(s) seleccionado(s)
                  </p>
                )}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: '0.5rem 0' }}>
                  <input
                    type="checkbox"
                    id="esPortada"
                    checked={esPortada}
                    onChange={(e) => setEsPortada(e.target.checked)}
                  />
                  <label htmlFor="esPortada" style={styles.label}>
                    Usar la primera imagen del lote como portada
                  </label>
                </div>
                <button onClick={handleAgregarImagenes} className="btn btn-primario" disabled={subiendoImagen}>
                  {subiendoImagen ? 'Subiendo...' : 'Agregar imágenes'}
                </button>
              </div>

              <div style={styles.listaImagenes}>
                {imagenes.length === 0 ? (
                  <p style={styles.mensaje}>No hay imágenes registradas para esta propiedad.</p>
                ) : (
                  <div style={styles.gridImagenes}>
                    {imagenes.map(img => (
                      <div key={img.id_imagen} style={styles.imagenCard}>
                        <img
                          src={img.url_imagen}
                          alt="Propiedad"
                          style={styles.imagen}
                          onError={(e) => { e.target.src = 'https://via.placeholder.com/150?text=Sin+imagen' }}
                        />
                        {img.es_portada ? (
                          <span style={styles.badgePortada}>⭐ Portada</span>
                        ) : (
                          <button
                            onClick={() => handleMarcarPortada(img.id_imagen)}
                            className="btn btn-secundario btn-sm"
                          >
                            Usar como portada
                          </button>
                        )}
                        <button
                          onClick={() => handleEliminarImagen(img.id_imagen)}
                          className="btn btn-peligro btn-sm"
                        >
                          🗑️ Eliminar
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Modal de edición de propiedad */}
        {propiedadEditando && (() => {
          const pendientes = reservasPendientes.filter(reserva => reserva.id_propiedad === propiedadEditando.id_propiedad).length
          const precioCambio = Number.parseFloat(formEdicion.precio_mensual) !== Number.parseFloat(propiedadEditando.precio_mensual)

          return (
            <div style={styles.modalOverlay}>
              <div style={{ ...styles.modal, maxWidth: '640px' }}>
                <div style={styles.modalHeader}>
                  <h3 style={styles.modalTitulo}>✏️ Editar — {propiedadEditando.titulo}</h3>
                  <button onClick={() => setPropiedadEditando(null)} className="btn btn-suave btn-sm">✕</button>
                </div>

                {errorEdicion && <p style={styles.error}>{errorEdicion}</p>}

                <div style={styles.fila}>
                  <div style={styles.campo}>
                    <label htmlFor="tituloEdicion" style={styles.label}>Título *</label>
                    <input id="tituloEdicion" name="titulo" value={formEdicion.titulo} onChange={handleCambioEdicion} style={styles.input} />
                  </div>
                  <div style={styles.campo}>
                    <label htmlFor="tipoEdicion" style={styles.label}>Tipo</label>
                    <select id="tipoEdicion" name="tipo" value={formEdicion.tipo} onChange={handleCambioEdicion} style={styles.input}>
                      <option value="apartamento">Apartamento</option>
                      <option value="casa">Casa</option>
                      <option value="local">Local comercial</option>
                      <option value="cuarto">Cuarto</option>
                    </select>
                  </div>
                </div>

                <div style={styles.campo}>
                  <label htmlFor="descripcionEdicion" style={styles.label}>Descripción</label>
                  <textarea id="descripcionEdicion" name="descripcion" value={formEdicion.descripcion} onChange={handleCambioEdicion} style={styles.textarea} />
                </div>

                <div style={styles.fila}>
                  <div style={styles.campo}>
                    <label htmlFor="habitacionesEdicion" style={styles.label}>Habitaciones</label>
                    <input id="habitacionesEdicion" type="number" name="habitaciones" value={formEdicion.habitaciones} onChange={handleCambioEdicion} style={styles.input} />
                  </div>
                  <div style={styles.campo}>
                    <label htmlFor="banosEdicion" style={styles.label}>Baños</label>
                    <input id="banosEdicion" type="number" name="banos" value={formEdicion.banos} onChange={handleCambioEdicion} style={styles.input} />
                  </div>
                  <div style={styles.campo}>
                    <label htmlFor="metrosCuadradosEdicion" style={styles.label}>Metros cuadrados</label>
                    <input id="metrosCuadradosEdicion" type="number" name="metros_cuadrados" value={formEdicion.metros_cuadrados} onChange={handleCambioEdicion} style={styles.input} />
                  </div>
                </div>

                <div style={styles.fila}>
                  <div style={styles.campo}>
                    <label htmlFor="departamentoEdicion" style={styles.label}>Departamento *</label>
                    <input id="departamentoEdicion" name="departamento" value={formEdicion.departamento} onChange={handleCambioEdicion} style={styles.input} />
                  </div>
                  <div style={styles.campo}>
                    <label htmlFor="municipioEdicion" style={styles.label}>Municipio *</label>
                    <input id="municipioEdicion" name="municipio" value={formEdicion.municipio} onChange={handleCambioEdicion} style={styles.input} />
                  </div>
                </div>
                <div style={styles.campo}>
                  <label htmlFor="direccionEdicion" style={styles.label}>Dirección exacta *</label>
                  <input id="direccionEdicion" name="direccion" value={formEdicion.direccion} onChange={handleCambioEdicion} style={styles.input} />
                </div>

                <div style={styles.campo}>
                  <label style={styles.label}>Ubicación exacta en el mapa</label>
                  <SelectorUbicacion
                    latitud={formEdicion.latitud}
                    longitud={formEdicion.longitud}
                    onChange={({ latitud, longitud }) => setFormEdicion(formActual => ({ ...formActual, latitud, longitud }))}
                    departamento={formEdicion.departamento}
                    municipio={formEdicion.municipio}
                    direccion={formEdicion.direccion}
                  />
                </div>

                <div style={styles.campo}>
                  <label htmlFor="precioMensualEdicion" style={styles.label}>Renta mensual que deseas recibir (L.) *</label>
                  <input id="precioMensualEdicion" type="number" name="precio_mensual" value={formEdicion.precio_mensual} onChange={handleCambioEdicion} style={styles.input} />
                </div>

                {precioCambio && (
                  <p style={styles.avisoEdicion}>
                    Los contratos ya aprobados no cambian: conservan el precio con el que se firmaron.
                    {pendientes > 0 && ` Esta propiedad tiene ${pendientes} solicitud(es) pendiente(s); se aprobarán con el nuevo precio, que puede ser distinto al que vio el inquilino al solicitar.`}
                  </p>
                )}

                <div style={styles.bloqueEstadias}>
                  <p style={styles.tituloEstadias}>Estadías cortas</p>
                  <SimuladorPrecios precioMensual={formEdicion.precio_mensual} />
                  <div style={styles.fila}>
                    <div style={styles.checkEstadias}>
                      <input
                        type="checkbox"
                        id="aceptaCortasEdicion"
                        checked={formEdicion.acepta_estadias_cortas}
                        onChange={(e) => setFormEdicion({ ...formEdicion, acepta_estadias_cortas: e.target.checked })}
                      />
                      <label htmlFor="aceptaCortasEdicion" style={styles.label}>Acepto estadías de menos de 28 noches</label>
                    </div>
                    <div style={styles.campo}>
                      <label htmlFor="estanciaMinimaEdicion" style={styles.label}>Estancia mínima (noches)</label>
                      <input id="estanciaMinimaEdicion" type="number" min="1" name="estancia_minima_noches" value={formEdicion.estancia_minima_noches} onChange={handleCambioEdicion} style={styles.input} />
                    </div>
                  </div>
                </div>

                <p style={styles.notaEdicion}>
                  El estado de la propiedad no se edita aquí: cambia solo con las
                  reservas y contratos.
                </p>

                <button onClick={handleGuardarEdicion} className="btn btn-primario" disabled={guardandoEdicion}>
                  {guardandoEdicion ? 'Guardando...' : 'Guardar cambios'}
                </button>
              </div>
            </div>
          )
        })()}

        {/* Modal de calificación */}
        {contratoACalificar && (
          <div style={styles.modalOverlay}>
            <div style={{ ...styles.modal, maxWidth: '400px' }}>
              <div style={styles.modalHeader}>
                <h3 style={styles.modalTitulo}>⭐ Calificar al inquilino</h3>
                <button onClick={() => setContratoACalificar(null)} className="btn btn-suave btn-sm">✕</button>
              </div>

              {error && <p style={styles.error}>{error}</p>}

              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'center' }}>
                  {[1, 2, 3, 4, 5].map(estrella => (
                    <button
                      key={estrella}
                      type="button"
                      onClick={() => setPuntuacionCalificar(estrella)}
                      style={{ background: 'none', border: 'none', fontSize: '2rem', color: '#ffc107', cursor: 'pointer', padding: 0 }}
                    >
                      {estrella <= puntuacionCalificar ? '★' : '☆'}
                    </button>
                  ))}
                </div>
                <textarea
                  placeholder="Comentario (opcional)"
                  value={comentarioCalificar}
                  onChange={(e) => setComentarioCalificar(e.target.value)}
                  style={styles.textarea}
                />
                <button
                  onClick={handleEnviarCalificacion}
                  className="btn btn-primario"
                  disabled={enviandoCalificacion}
                >
                  {enviandoCalificacion ? 'Enviando...' : 'Enviar calificación'}
                </button>
              </div>
            </div>
          </div>
        )}
    </div>
  )
}

const styles = {
  saldoPlataforma: { margin: '0.4rem 0 0', fontSize: '0.88rem', color: '#1a3a6b', backgroundColor: '#eef4ff', border: '1px solid #c9dafc', borderRadius: '4px', padding: '0.4rem 0.7rem', display: 'inline-block' },
  avisoPagos: { margin: '0 0 1rem', color: '#6b5200', backgroundColor: '#fff8e1', border: '1px solid #ffe08a', borderRadius: '4px', padding: '0.6rem 0.8rem', fontSize: '0.88rem' },
  container: {
    padding: '2rem',
    fontFamily: 'sans-serif',
    backgroundColor: '#f5f5f5',
    minHeight: '100vh'
  },
  titulo: {
    fontSize: '2rem',
    color: 'var(--rt-tinta)',
    marginBottom: '0.3rem'
  },
  subtitulo: {
    color: '#888',
    marginBottom: '2rem'
  },
  statsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
    gap: '1rem',
    marginBottom: '2.5rem'
  },
  statCard: {
    backgroundColor: 'white',
    borderRadius: '8px',
    padding: '1.5rem',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '0.5rem',
    boxShadow: '0 2px 8px rgba(0,0,0,0.08)'
  },
  statIcono: { fontSize: '2rem' },
  statNumero: { fontSize: '2rem', fontWeight: 'bold', color: 'var(--rt-tinta)' },
  statLabel: { fontSize: '0.85rem', color: '#888', textAlign: 'center' },
  seccion: {
    backgroundColor: 'white',
    borderRadius: '8px',
    padding: '1.5rem',
    boxShadow: '0 2px 8px rgba(0,0,0,0.08)'
  },
  seccionHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: '1rem',
    flexWrap: 'wrap',
    marginBottom: '1rem'
  },
  seccionTitulo: { fontSize: '1.2rem', color: 'var(--rt-tinta)', margin: 0 },
  formulario: {
    backgroundColor: '#f9f9f9',
    borderRadius: '8px',
    padding: '1.5rem',
    marginBottom: '1.5rem',
    border: '1px solid #eee'
  },
  formTitulo: { color: 'var(--rt-tinta)', marginBottom: '1rem', marginTop: 0 },
  fila: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
    gap: '1rem',
    marginBottom: '1rem'
  },
  campo: { display: 'flex', flexDirection: 'column', gap: '0.4rem', marginBottom: '1rem' },
  label: { fontSize: '0.85rem', color: '#555', fontWeight: 'bold' },
  input: {
    padding: '0.6rem 0.8rem',
    borderRadius: '4px',
    border: '1px solid #ddd',
    fontSize: '0.95rem',
    outline: 'none'
  },
  textarea: {
    padding: '0.6rem 0.8rem',
    borderRadius: '4px',
    border: '1px solid #ddd',
    fontSize: '0.95rem',
    outline: 'none',
    minHeight: '80px',
    resize: 'vertical'
  },
  tabla: { width: '100%', borderCollapse: 'collapse' },
  th: {
    textAlign: 'left',
    padding: '0.75rem 1rem',
    backgroundColor: 'var(--rt-tinta)',
    color: 'white',
    fontSize: '0.85rem'
  },
  tr: { borderBottom: '1px solid #eee' },
  td: { padding: '0.75rem 1rem', fontSize: '0.9rem', color: '#333', textTransform: 'capitalize' },
  badge: {
    padding: '0.3rem 0.7rem',
    borderRadius: '20px',
    color: 'white',
    fontSize: '0.75rem',
    fontWeight: 'bold'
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
  error: {
    backgroundColor: '#ffe0e0',
    color: 'var(--rt-rojo)',
    padding: '0.8rem',
    borderRadius: '4px',
    textAlign: 'center',
    marginBottom: '1rem',
    fontSize: '0.9rem'
  },
  mensaje: { textAlign: 'center', color: '#888', padding: '2rem' },
    resumenPagosHeader: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      cursor: 'pointer'
    },
    encabezadoBoton: {
      background: 'none',
      border: 'none',
      padding: 0,
      width: '100%',
      textAlign: 'left',
      font: 'inherit',
      color: 'inherit'
    },
    resumenPagosTexto: {
      margin: '0.3rem 0 0 0',
      fontSize: '0.85rem',
      color: '#888'
    },
    flechaToggle: {
      color: '#888',
      fontSize: '0.9rem'
    },
    calificacionYaEnviada: {
      fontSize: '0.9rem',
      color: '#ffc107',
      alignSelf: 'center'
    },
    botonEditar: {
      padding: '0.4rem 0.8rem',
      backgroundColor: 'var(--rt-tinta)',
      color: 'white',
      border: 'none',
      borderRadius: '4px',
      cursor: 'pointer',
      fontSize: '0.8rem',
      fontWeight: 'bold'
    },
    avisoEdicion: {
      backgroundColor: '#fff4e0',
      color: '#b26a00',
      padding: '0.7rem 0.9rem',
      borderRadius: '4px',
      fontSize: '0.82rem',
      margin: '0 0 1rem 0',
      lineHeight: 1.5
    },
    notaEdicion: {
      fontSize: '0.78rem',
      color: '#888',
      margin: '0 0 0.5rem 0'
    },
    bloqueEstadias: {
      backgroundColor: '#fff',
      border: '1px solid #eee',
      borderRadius: '8px',
      padding: '1rem 1.2rem',
      marginBottom: '1rem'
    },
    tituloEstadias: {
      margin: '0 0 0.3rem 0',
      fontWeight: 'bold',
      color: 'var(--rt-tinta)',
      fontSize: '0.95rem'
    },
    textoEstadias: {
      margin: '0 0 0.8rem 0',
      fontSize: '0.82rem',
      color: '#666',
      lineHeight: 1.5
    },
    checkEstadias: {
      display: 'flex',
      alignItems: 'center',
      gap: '0.5rem'
    },
    inputDeposito: {
      width: '100px',
      padding: '0.4rem 0.6rem',
      borderRadius: '4px',
      border: '1px solid #ddd',
      fontSize: '0.85rem'
    },
    textareaCheckin: {
      width: '160px',
      minHeight: '50px',
      padding: '0.4rem 0.6rem',
      borderRadius: '4px',
      border: '1px solid #ddd',
      fontSize: '0.8rem',
      resize: 'vertical'
    },
    botonAprobar: {
      padding: '0.4rem 0.8rem',
      backgroundColor: 'var(--rt-verde)',
      color: 'white',
      border: 'none',
      borderRadius: '4px',
      cursor: 'pointer',
      fontSize: '0.8rem',
      fontWeight: 'bold'
    },
    botonRechazar: {
      padding: '0.4rem 0.8rem',
      backgroundColor: 'var(--rt-rojo)',
      color: 'white',
      border: 'none',
      borderRadius: '4px',
      cursor: 'pointer',
      fontSize: '0.8rem',
      fontWeight: 'bold'
    },
    botonImagenes: {
      padding: '0.4rem 0.8rem',
      backgroundColor: 'var(--rt-tinta)',
      color: 'white',
      border: 'none',
      borderRadius: '4px',
      cursor: 'pointer',
      fontSize: '0.8rem'
    },
    modalOverlay: {
      position: 'fixed',
      top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0,0,0,0.5)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1000
    },
    modal: {
      backgroundColor: 'white',
      borderRadius: '8px',
      padding: '2rem',
      width: '90%',
      maxWidth: '700px',
      maxHeight: '80vh',
      overflowY: 'auto',
      boxShadow: '0 4px 20px rgba(0,0,0,0.3)'
    },
    modalHeader: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: '1.5rem'
    },
    modalTitulo: {
      fontSize: '1.2rem',
      color: 'var(--rt-tinta)',
      margin: 0
    },
    botonCerrar: {
      backgroundColor: 'transparent',
      border: 'none',
      fontSize: '1.2rem',
      cursor: 'pointer',
      color: '#888'
    },
    agregarImagen: {
      backgroundColor: '#f9f9f9',
      borderRadius: '8px',
      padding: '1.2rem',
      marginBottom: '1.5rem',
      border: '1px solid #eee'
    },
    listaImagenes: {
      marginTop: '1rem'
    },
    gridImagenes: {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
      gap: '1rem'
    },
    imagenCard: {
      borderRadius: '8px',
      overflow: 'hidden',
      border: '1px solid #eee',
      display: 'flex',
      flexDirection: 'column',
      gap: '0.3rem',
      padding: '0 0 0.3rem 0'
    },
    imagen: {
      width: '100%',
      height: '120px',
      objectFit: 'cover'
    },
    badgePortada: {
      backgroundColor: '#ffc107',
      color: 'var(--rt-tinta)',
      fontSize: '0.75rem',
      fontWeight: 'bold',
      padding: '0.3rem 0.5rem',
      textAlign: 'center'
    },
    botonEliminar: {
      padding: '0.4rem',
      backgroundColor: 'var(--rt-rojo)',
      color: 'white',
      border: 'none',
      cursor: 'pointer',
      fontSize: '0.8rem',
      width: '100%'
    }
  }

export default PanelAdmin