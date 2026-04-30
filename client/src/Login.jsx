import { useState } from 'react';

const API_URL = import.meta.env.VITE_API_URL;

function Login({ onLogin }) {
  const [isLoginView, setIsLoginView] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState(''); // नवीन मेसेजसाठी

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const endpoint = isLoginView ? '/login' : '/register';
    
    try {
      const response = await fetch(`${API_URL}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      
      const data = await response.json();

      if (!response.ok) {
        setErrorMsg(data.message); // चुकीचा पासवर्ड किंवा ID असल्यास एरर
        return;
      }

      if (isLoginView) {
        localStorage.setItem('token', data.token);
        localStorage.setItem('username', data.username);
        localStorage.setItem('balance', data.balance);
        localStorage.setItem('role', data.role || 'player');
        
        onLogin(data.username, data.balance, data.token, data.role || 'player');
      } else {
        setSuccessMsg(data.message);
        setIsLoginView(true); // रजिस्टर झाल्यावर आपोआप लॉगिन पेजवर नेणे
      }
    } catch {
      setErrorMsg("Backend server is not running!");
    }
  };

  return (
    <div style={{ backgroundColor: '#1a1a1a', minHeight: '100vh', display: 'flex', justifyContent: 'center', alignItems: 'center', color: 'white', fontFamily: 'sans-serif' }}>
      <div style={{ backgroundColor: '#222', padding: '40px', borderRadius: '10px', textAlign: 'center', width: '350px', border: '1px solid #444' }}>
        <h2>{isLoginView ? 'Login to Aviator' : 'Create Account'}</h2>
        
        {errorMsg && <p style={{ color: '#ff4d4d', backgroundColor: '#330000', padding: '10px', borderRadius: '5px' }}>{errorMsg}</p>}
        {successMsg && <p style={{ color: '#00e676', backgroundColor: '#003300', padding: '10px', borderRadius: '5px' }}>{successMsg}</p>}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '15px', marginTop: '20px' }}>
          <input type="text" placeholder="Username" required value={username} onChange={(e) => setUsername(e.target.value)} style={{ padding: '12px', borderRadius: '5px', border: 'none', fontSize: '16px' }} />
          <input type="password" placeholder="Password" required value={password} onChange={(e) => setPassword(e.target.value)} style={{ padding: '12px', borderRadius: '5px', border: 'none', fontSize: '16px' }} />
          
          <button type="submit" style={{ padding: '12px', backgroundColor: '#e50b20', color: 'white', border: 'none', borderRadius: '5px', fontSize: '18px', fontWeight: 'bold', cursor: 'pointer' }}>
            {isLoginView ? 'LOGIN' : 'REGISTER'}
          </button>
        </form>

        <p style={{ marginTop: '20px', fontSize: '14px', color: '#aaa', cursor: 'pointer' }} onClick={() => { setIsLoginView(!isLoginView); setErrorMsg(''); setSuccessMsg(''); }}>
          {isLoginView ? "Don't have an account? Register" : "Already have an account? Login"}
        </p>
      </div>
    </div>
  );
}

export default Login;