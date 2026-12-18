//components/ProtectedRoute.js
import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import API from '../api/api';  
import toast from 'react-hot-toast';

 
const ProtectedRoute = ({ children, roles }) => {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState(null);
  const [serverUnreachable, setServerUnreachable] = useState(false);
  // A Render cold start can hold /api/auth/me for ~50s: after 8s, say why.
  const [slowServer, setSlowServer] = useState(false);

  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => setSlowServer(true), 8000);
    return () => clearTimeout(timer);
  }, [loading]);

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const { data } = await API.get('/api/auth/me', { withCredentials: true });
        setUser(data.user);

      } catch (err) {
        const status = err.response?.status;
        if (status === 403) {
          toast.error('Your account has been deactivated. Contact admin.');
        } else if (!status || status >= 500) {
          toast.error('Server unreachable — please try again.');
          setServerUnreachable(true);
        }
        setUser(null);
      } finally {
        setLoading(false);
      }

    };
    fetchUser();
  }, []);


  if (loading) {
    return (
      <div>
        Loading...
        <div role="status">
          {slowServer && <p>The server is waking up. This can take up to a minute.</p>}
        </div>
      </div>
    );
  }
  // Don't redirect to /login on a server outage — re-entering credentials won't fix it,
  // and it would misleadingly imply the problem is the user's session.
  if (serverUnreachable) return <div>Server unreachable — please try again later.</div>;
  if (!user) return <Navigate to="/login" replace />; // if user is not logged in, redirect to login page
  if (roles && !roles.includes(user.role)) { // if user does not have the required role, redirect to home page
    toast.error("You don't have permission to access that page.");
    return <Navigate to="/" replace />;
  }

  return children;
};

export default ProtectedRoute;
