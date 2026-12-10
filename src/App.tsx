import { BrandIntro } from "./components/BrandIntro";
import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { LangProvider } from "./i18n";
import { AuthProvider, RequireRole } from "./auth";
import { Forgot, Landing, Login, Register, Role } from "./screens/public";
import { Talk } from "./screens/talk";
import { MemoryLane } from "./screens/memories";
import { Interactions, PatientHome, PatientInteractions, PatientMeds, PatientShell, PatientToday } from "./screens/patient";
import { Profile, PatientCare, Settings } from "./screens/account";
import { DrugDetail, Library } from "./screens/library";
import { EgyptDementia } from "./screens/eg";
import {
  CaregiverHome,
  CaregiverPatient,
  CaregiverShell,
  CarePatientInteractions,
  CarePatientMeds,
  CarePatientTeam, CarePatientCheckin,
  CarePatientMemories,
  CarePatientSafety, CarePatientDiary,
  CarePatientToday,
} from "./screens/caregiver";

export default function App() {
  return (
    <LangProvider>
      <BrandIntro />
      <AuthProvider>
        <HashRouter>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/role" element={<Role />} />
            <Route path="/login/:role" element={<Login />} />
            <Route path="/register/:role" element={<Register />} />
            <Route path="/forgot/:role" element={<Forgot />} />
            <Route
              path="/patient"
              element={
                <RequireRole role="patient">
                  <PatientShell />
                </RequireRole>
              }
            >
              <Route index element={<PatientHome />} />
              <Route path="today" element={<PatientToday />} />
              <Route path="meds" element={<PatientMeds />} />
              <Route path="library" element={<Library />} />
              <Route path="library/:id" element={<DrugDetail />} />
              <Route path="dementia" element={<EgyptDementia />} />
              <Route path="interactions" element={<PatientInteractions />} />
              <Route path="care" element={<PatientCare />} />
              <Route path="memories" element={<MemoryLane />} />
              <Route path="talk" element={<Talk />} />
              <Route path="profile" element={<Profile />} />
              <Route path="settings" element={<Settings />} />
            </Route>
            <Route
              path="/caregiver"
              element={
                <RequireRole role="caregiver">
                  <CaregiverShell />
                </RequireRole>
              }
            >
              <Route index element={<CaregiverHome />} />
              <Route path="patients/:pid" element={<CaregiverPatient />}>
                <Route path="today" element={<CarePatientToday />} />
                <Route path="meds" element={<CarePatientMeds />} />
                <Route path="interactions" element={<CarePatientInteractions />} />
                <Route path="safety" element={<CarePatientSafety />} />
                <Route path="diary" element={<CarePatientDiary />} />
                <Route path="checkin" element={<CarePatientCheckin />} />
                <Route path="memories" element={<CarePatientMemories />} />
                <Route path="team" element={<CarePatientTeam />} />
              </Route>
              <Route path="library" element={<Library />} />
              <Route path="library/:id" element={<DrugDetail />} />
              <Route path="dementia" element={<EgyptDementia />} />
              <Route path="interactions" element={<Interactions />} />
              <Route path="profile" element={<Profile />} />
              <Route path="settings" element={<Settings />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </HashRouter>
      </AuthProvider>
    </LangProvider>
  );
}
