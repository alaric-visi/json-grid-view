import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import { JsonGridView } from './JsonGridView';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <JsonGridView />
  </React.StrictMode>,
);
