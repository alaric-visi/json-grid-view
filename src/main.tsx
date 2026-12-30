import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource-variable/host-grotesk';
import './styles/index.css';
import { JsonGridView } from './app/JsonGridView';

ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
        <JsonGridView />
    </React.StrictMode>,
);
