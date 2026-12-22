// src/pages/LegacyGameRedirect.jsx
import React from 'react';
import { Navigate, useParams } from 'react-router';
import { NotFoundPage } from './NotFoundPage';
import { PUZZLES, paths } from '../routes/routeConfig';

export function LegacyGameRedirect() {
  const { size } = useParams();
  if (size && PUZZLES.includes(size)) {
    return <Navigate to={paths.game(size)} replace />;
  }
  return <NotFoundPage />;
}
