
import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth";

import Layout from "./components/Layout";
import Admin from "./pages/Admin";
import Dashboard from "./pages/Dashboard";
import Demo from "./pages/Demo";
import Files from "./pages/Files";
import Login from "./pages/Login";
import NewAnalysis from "./pages/NewAnalysis";
import Reports from "./pages/Reports";
import Results from "./pages/Results";
import Tasks from "./pages/Tasks";
import Profile from "./pages/Profile";

export default function App() {
  const { user, loading } = useAuth();

  if (loading) {
    return <p style={{ padding: 40 }}>Chargement…</p>;
  }

  if (!user) {
    return (
      <Routes>
        <Route path="*" element={<Login />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="files" element={<Files />} />
        <Route path="analyses/new" element={<NewAnalysis />} />
        <Route path="results" element={<Results />} />
        <Route path="results/:id" element={<Results />} />
        <Route path="tasks" element={<Tasks />} />
        <Route path="reports" element={<Reports />} />
        <Route path="demo" element={<Demo />} />

        {/* Nouvelle page de profil */}
        <Route path="profile" element={<Profile />} />

        {user.role === "admin" && (
          <Route path="admin" element={<Admin />} />
        )}

        <Route
          path="*"
          element={<Navigate to="/" replace />}
        />
      </Route>
    </Routes>
  );
}
