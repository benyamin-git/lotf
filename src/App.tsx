import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { AppShell } from './app/AppShell'
import {
  HistoryPlaceholder,
  HomePlaceholder,
  PeoplePlaceholder,
  ProfilePlaceholder,
  SettingsPlaceholder,
} from './app/placeholder-pages'

const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/'

export default function App() {
  return (
    <BrowserRouter basename={basename}>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/home" element={<HomePlaceholder />} />
          <Route path="/people" element={<PeoplePlaceholder />} />
          <Route path="/people/:id" element={<ProfilePlaceholder />} />
          <Route path="/history" element={<HistoryPlaceholder />} />
          <Route path="/settings" element={<SettingsPlaceholder />} />
          <Route path="*" element={<Navigate to="/home" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
