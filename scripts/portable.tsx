import React from 'react';import {createRoot} from 'react-dom/client';import Store from '../src/components/Store';
const props=JSON.parse(document.getElementById('waqar-data')!.textContent||'{}');createRoot(document.getElementById('waqar-app')!).render(<Store {...props}/>);
