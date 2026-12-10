import React from 'react';
import ReactDOM from 'react-dom/client';
import { Provider } from 'react-redux';
import store from './lib/stores/store';
import App from './App';
import { installerVerrouDefilement } from './lib/storage/verrouDefilement';
import { capterParrainDeLAdresse } from './lib/storage/parrainLien';
import './index.css';

// Une seule fois pour tout le site : la page se fige derrière n'importe quelle
// fenêtre ouverte (voir verrouDefilement.js).
installerVerrouDefilement();

// Le lien de parrainage (`?parrain=CODE`, sur n'importe quelle page) : le code est retenu 30 jours (parrainLien.js).
capterParrainDeLAdresse(window.location.search);

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <Provider store={store}>
      <App />
    </Provider>
  </React.StrictMode>,
);
