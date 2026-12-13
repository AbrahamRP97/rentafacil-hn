import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import Navbar from './components/Navbar'
import Home from './pages/Home'
import Propiedades from './pages/Propiedades'
import DetallePropiedad from './pages/DetallePropiedad'
import Login from './pages/Login'
import Registro from './pages/Registro'
import PanelAdmin from './pages/PanelAdmin'
import Mensajes from './pages/Mensajes'
import ChatConversacion from './pages/ChatConversacion'
import MisReservas from './pages/MisReservas'
import MisFavoritos from './pages/MisFavoritos'
import ContratoDigital from './pages/ContratoDigital'
import MiPerfil from './pages/MiPerfil'
import ReciboPago from './pages/ReciboPago'
import CompletarPerfil from './pages/CompletarPerfil'
import AdminPlataforma from './pages/AdminPlataforma'
import RutaProtegida from './components/RutaProtegida'
import './index.css'
import './botones.css'
import './responsive.css'

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  })
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <Navbar />
        <Routes>
          <Route path="/"                element={<Home />} />
          <Route path="/propiedades"     element={<Propiedades />} />
          <Route path="/propiedades/:id" element={<DetallePropiedad />} />
          <Route path="/login"           element={<Login />} />
          <Route path="/registro"        element={<Registro />} />
          <Route path="/completar-perfil" element={<CompletarPerfil />} />
          <Route path="/admin"           element={
            <RutaProtegida rol="anfitrion">
              <PanelAdmin />
            </RutaProtegida>
          } />
          <Route path="/mensajes" element={
            <RutaProtegida>
              <Mensajes />
            </RutaProtegida>
          } />
          <Route path="/mensajes/:id_propiedad/:id_otro" element={
            <RutaProtegida>
              <ChatConversacion />
            </RutaProtegida>
          } />
          <Route path="/mis-reservas" element={
            <RutaProtegida rol="inquilino">
              <MisReservas />
            </RutaProtegida>
          } />
          <Route path="/mis-favoritos" element={
            <RutaProtegida rol="inquilino">
              <MisFavoritos />
            </RutaProtegida>
          } />
          <Route path="/perfil" element={
            <RutaProtegida>
              <MiPerfil />
            </RutaProtegida>
          } />
          <Route path="/admin-plataforma" element={
            <RutaProtegida>
              <AdminPlataforma />
            </RutaProtegida>
          } />
          <Route path="/recibo/:id_pago" element={
            <RutaProtegida>
              <ReciboPago />
            </RutaProtegida>
          } />
          <Route path="/contrato/:id_contrato" element={
            <RutaProtegida>
              <ContratoDigital />
            </RutaProtegida>
          } />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>
)