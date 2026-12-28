import React from 'react';
import { useService } from '../../helpers/useData';
import ProjectsList from '../../components/projects/ProjectsList';
import { getProjects } from '../../services/projectService';

const Dashboard: React.FC = () => {
  const [loading, error, projects] = useService(getProjects);

  return (
    <article className='dashboard-page'>
      <div className='page-heading'>
        <div className='heading-copy'>
          <h1>Dashboard</h1>
          <p className='page-intro'>
            A quick look at the projects you are tracking.
          </p>
        </div>
      </div>
      {loading ? (
        <span>Loading...</span>
      ) : error || projects === null ? (
        <div className='empty-state'>Projects could not be loaded.</div>
      ) : (
        <section className='dashboard-projects'>
          <h2 className='section-heading'>Your projects</h2>
          <ProjectsList projects={projects} />
        </section>
      )}
    </article>
  );
};

export default Dashboard;
