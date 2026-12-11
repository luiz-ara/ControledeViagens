import React from 'react';

const PageLoader: React.FC = () => (
  <div className="page-loader" role="status" aria-label="Carregando">
    <div className="page-loader-spinner" />
  </div>
);

export default PageLoader;
