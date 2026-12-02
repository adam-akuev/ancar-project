import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { statusOf } from './api/http';
import { AppShell, GuestOnly, RequireAuth } from './components/AppShell';
import { ConfirmHost, Toaster } from './components/ui';
import { LandingPage } from './pages/Landing';
import { AuthPage } from './pages/Auth';
import { CatalogPage } from './pages/Catalog';
import { MyLearningPage, TeachingPage } from './pages/Dashboards';
import { CoursePage } from './pages/CoursePage';
import { LearnPage } from './pages/Learn';
import { ManagePage } from './pages/Manage';
import { QuizEditPage, QuizTakePage } from './pages/Quiz';
import { CertificateViewPage, CertificatesPage, VerifyPage } from './pages/Certificates';
import { ProfilePage } from './pages/Profile';
import { AnalyticsPage } from './pages/Analytics';
import { SkillsPage } from './pages/Skills';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // 4xx повторять бессмысленно
      retry: (count, err) => {
        const s = statusOf(err);
        return count < 2 && (s === undefined || s >= 500) && s !== 500;
      },
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<GuestOnly><AuthPage mode="login" /></GuestOnly>} />
          <Route path="/register" element={<GuestOnly><AuthPage mode="register" /></GuestOnly>} />
          <Route path="/verify" element={<VerifyPage />} />
          {/* Вне AppShell: при печати на листе только сертификат */}
          <Route path="/certificates/:id" element={<RequireAuth roles={['STUDENT']}><CertificateViewPage /></RequireAuth>} />
          <Route path="/verify/:certificateNumber" element={<VerifyPage />} />

          <Route element={<RequireAuth><AppShell /></RequireAuth>}>
            <Route path="/courses" element={<CatalogPage />} />
            <Route path="/courses/:courseId" element={<CoursePage />} />
            <Route path="/courses/:courseId/learn/:lessonId?" element={<LearnPage />} />
            <Route path="/courses/:courseId/manage" element={<RequireAuth roles={['TEACHER', 'ADMIN']}><ManagePage /></RequireAuth>} />
            <Route path="/courses/:courseId/analytics" element={<RequireAuth roles={['TEACHER', 'ADMIN']}><AnalyticsPage /></RequireAuth>} />
            <Route path="/courses/:courseId/quiz" element={<RequireAuth roles={['STUDENT']}><QuizTakePage /></RequireAuth>} />
            <Route path="/courses/:courseId/quiz/edit" element={<RequireAuth roles={['TEACHER', 'ADMIN']}><QuizEditPage /></RequireAuth>} />
            <Route path="/learning" element={<RequireAuth roles={['STUDENT']}><MyLearningPage /></RequireAuth>} />
            <Route path="/teaching" element={<RequireAuth roles={['TEACHER']}><TeachingPage /></RequireAuth>} />
            <Route path="/skills" element={<RequireAuth roles={['STUDENT']}><SkillsPage /></RequireAuth>} />
            <Route path="/certificates" element={<RequireAuth roles={['STUDENT']}><CertificatesPage /></RequireAuth>} />
            <Route path="/profile" element={<RequireAuth roles={['STUDENT', 'TEACHER']}><ProfilePage /></RequireAuth>} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <Toaster />
        <ConfirmHost />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
