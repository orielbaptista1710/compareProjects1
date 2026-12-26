// this is my cro migrated vite APP.js 
import { Suspense, lazy } from "react";
import 
{ BrowserRouter as Router,
   Routes, Route, 
   useLocation, 
  //  matchPath 
  } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
// import { ReactQueryDevtools } from '@tanstack/react-query-devtools';

import Disclaimer from "./shared/Documents/Disclaimer";

import CompareSync from "./components/CompareSync";

// For Disclaimer — add <Disclaimer /> in your App.jsx layout (outside the Router
// Switch but inside the Router) so it shows on every page:

import Toasts from './shared/Toasts/Toasts';

 
import { HeadProvider  } from "react-head";
import { CompareProvider, useCompare } from "./contexts/CompareContext";

import { CustomerActivityProvider } from "./contexts/CustomerActivityContext";

import Breadcrumbs from "./shared/Breadcrumbs/Breadcrumbs"

import LoadingSpinner from './shared/LoadingSpinners/LoadingSpinner';

import Header from './shared/Header/Header';
import Footer from './shared/Footer/Footer';
import NavigationBar from './shared/NavigationBar/NavigationBar';
import ProtectedRoute from './components/ProtectedRoute';
import ProtectedCustomerRoute from "./components/ProtectedCustomerRoute";
import { DEVELOPER_ROLES, USER_ROLES } from "./constants/roles";

import ErrorBoundary from './shared/ErrorBoundary/ErrorBoundary';

// contexts
import { AuthProvider } from "./contexts/AuthContext";
import { CityProvider } from "./contexts/CityContext";


// import useCompareList from "./hooks/useCompareList";

const loadHome = () => import('./pages/Home/Home');
const loadProperties = () => import('./pages/Properties/Properties');
const loadPropertyPage = () => import('./pages/PropertyPage/PropertyPage');
const Home = lazy(loadHome);
const Properties = lazy(loadProperties);
// File is not named "Privacypolicy": ad blockers (Brave Shields, uBlock) block that URL in `vite dev`, which white-screens the app.
const PrivacyPolicy = lazy(() => import("./shared/Documents/DataPolicy"));
const Terms = lazy(() => import("./shared/Documents/Terms"));
const Compare = lazy(() => import('./pages/Compare/Compare'));
const PropertyPage = lazy(loadPropertyPage);
const SupportHelp = lazy(() => import('./pages/SupportAndHelp/SupportHelp'));
const Interiors = lazy(() => import('./pages/HomeInteriors/Interiors'));
const UpnaLoan = lazy(() => import('./pages/UupnaLoans/UpnaLoansHome'));
const PropertyGuide = lazy(() => import('./pages/PropertyGuideBlog/PropertyGuide'));
const ErrorPage = lazy(() => import("./pages/ErrorPage"));
 
const LoginPage = lazy(() => import('./pages/Auth/DeveloperAdminAuth/LoginPage'));
const CustomerSignupPage = lazy(() => import('./pages/Auth/CustomerAuth/CustomerSignupPage'));
const CustomerLoginPage = lazy(() => import('./pages/Auth/CustomerAuth/CustomerLoginPage'));
const CustomerProfilePage = lazy(() => import('./pages/CustomerProfileDashboard/CustomerProfilePage'));
const PostProperty = lazy(() => import('./pages/PostProperty/PostProperty'));
const Dashboard = lazy(() => import('./pages/DeveloperDashboard/Dashboard'));
const AdminDashboard = lazy(() => import('./pages/Admin/AdminDashboard'));

// AuthProvider shows nothing until the login check is done, and lazy() only starts
// downloading a page when it is shown. Start the main landing pages right away.
const { pathname } = window.location;
if (pathname === "/") loadHome().catch(() => {}); // lazy() retries and reports a real failure
else if (pathname === "/properties") loadProperties().catch(() => {});
else if (pathname.startsWith("/property/")) loadPropertyPage().catch(() => {});

// Create a query client
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
      staleTime: 5 * 60 * 1000, 
    },
  },
});

const AppContent = () => {   
  const { compareList, setCompareList, addToCompare, removeFromCompare } = useCompare();
  const location = useLocation();

const hideBreadcrumbRoutes = [
  "/login",
  "/customer-login",
  "/customer-signup",
  "/agent-login",
  "/agent-signup",
  "/admin",
  "/customer-profile",
  "/dashboard",
  "/post-property",

];

const showBreadcrumbs = !hideBreadcrumbRoutes.some((path) =>
  location.pathname.startsWith(path)
);

  return (
    <>
      <Header compareCount={compareList.length} />
      <CompareSync />
      {location.pathname === "/" && <NavigationBar />}

      {showBreadcrumbs && <Breadcrumbs />}

        <Suspense fallback={
          <div>
            <LoadingSpinner text="Loading page..." />
          </div>
        }>

        
      <Routes>
        {/*  Public  */}
        <Route path="/" element={<Home />} />
        <Route path="/properties" element={
          <Properties
            addToCompare={addToCompare}
            removeFromCompare={removeFromCompare}
            compareList={compareList}
          />
        } />
        <Route path="/compare" element={ 
          <Compare
            compareList={compareList}
            setCompareList={setCompareList}   // now works
            removeFromCompare={removeFromCompare}
            addToCompare={addToCompare}
          />
        } />
        <Route path="/property/:id" element={<PropertyPage 
        addToCompare={addToCompare} compareList={compareList} 
        />} />
        <Route path="/supportHelp" element={<SupportHelp />} />
        <Route path="/interior" element={<Interiors />} />
        <Route path="/apnaloan" element={<UpnaLoan />} />
        <Route path="/property-guide" element={<PropertyGuide />} />

        {/*  Legal  */}
        <Route path="/privacy-policy" element={<PrivacyPolicy />} />
        <Route path="/terms"          element={<Terms />} />

        {/*  Auth  */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/customer-signup" element={<CustomerSignupPage />} />
        <Route path="/customer-login" element={<CustomerLoginPage />} />
        {/* Agents use the same Firebase account as customers; these only change wording + signup fields */}
        <Route path="/agent-signup" element={<CustomerSignupPage isAgent />} />
        <Route path="/agent-login" element={<CustomerLoginPage isAgent />} />
        {/* Entry for posting (header POST PROPERTY). Always on: agents can sign up
            and developers can enquire even before customer listings open. */}
        <Route path="/post-property" element={<PostProperty />} />
        
        {/*  Protected  */}
        <Route path="/dashboard" element={
          <ProtectedRoute roles={DEVELOPER_ROLES}>
            <Dashboard />
          </ProtectedRoute>
        } />
        <Route path="/admin" element={
          <ProtectedRoute roles={[USER_ROLES.ADMIN]}>
            <AdminDashboard />
          </ProtectedRoute>
        } />    
        <Route path="/customer-profile" element={
          <ProtectedCustomerRoute>
            <CustomerProfilePage />
          </ProtectedCustomerRoute>
        } />     
        
        {/*  404  */}
        <Route path="*" element={<ErrorPage />} />
      </Routes>

      </Suspense>

      {/* Admin and customer profile are work screens: no marketing footer */}
      {!["/admin", "/customer-profile"].some((path) => location.pathname.startsWith(path)) && <Footer />}
      <Disclaimer />

      <Toasts />

    </>
  );
};
//need to check if CompareProvider needs to b outside CustomerActivityProvider
const App = () => (
  <QueryClientProvider client={queryClient}> 
    <HeadProvider > 
    <AuthProvider>
    <CustomerActivityProvider>
    <CompareProvider>
    <CityProvider> 
    <ErrorBoundary>
    <Router>
              <AppContent />
    </Router>
    </ErrorBoundary>
    </CityProvider>
    </CompareProvider>
    </CustomerActivityProvider>
    </AuthProvider>
    {/* {import.meta.env.MODE === "development" && <ReactQueryDevtools />} */}
    </HeadProvider >
  </QueryClientProvider>
);

export default App;
