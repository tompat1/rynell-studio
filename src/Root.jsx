import App from './App.jsx';
import { AudioProvider } from './contexts/AudioContext.jsx';
import { AuthProvider } from './contexts/AuthContext.jsx';
import { CmsProvider } from './contexts/CmsContext.jsx';
import { ProProvider } from './pro/ProContext.jsx';

/** The whole app for one path. Shared by the browser entry and the build-time pre-renderer. */
const Root = ({ path }) => (
  <AuthProvider>
    <CmsProvider>
      <AudioProvider>
        <ProProvider>
          <App path={path} />
        </ProProvider>
      </AudioProvider>
    </CmsProvider>
  </AuthProvider>
);

export default Root;
