import { getMiPerfilComo, getConversacionesPropietario, getConversacionesInquilino } from './api'

// Contador de mensajes sin leer de la barra. El perfil se pide una sola vez; cada vuelta pide solo la lista.
// actualizar() devuelve la suma de no_leidos, o null si la cuenta no tiene perfil de ese rol (404 de /perfil,
// o perfil de otro rol): no hay nada que contar y no vale la pena repetir. Cualquier otro error (401, 5xx,
// red) se lanza sin guardar nada, para que la vuelta siguiente vuelva a pedir el perfil
export function crearContadorNoLeidos(rol) {
  let perfil = null
  let sinPerfil = false

  const leerPerfil = async () => {
    try {
      return await getMiPerfilComo(rol)
    } catch (err) {
      if (err.response?.status === 404) return null
      throw err
    }
  }

  return async function actualizar() {
    if (sinPerfil) return null
    if (!perfil) {
      perfil = await leerPerfil()
      if (!perfil) {
        sinPerfil = true
        return null
      }
    }

    const { data } = rol === 'anfitrion'
      ? await getConversacionesPropietario(perfil.id_propietario)
      : await getConversacionesInquilino(perfil.id_inquilino)
    return data.reduce((suma, c) => suma + c.no_leidos, 0)
  }
}
