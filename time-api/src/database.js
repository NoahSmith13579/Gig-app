/**
 * Every query is scoped to the owner, so a project can't be read or changed
 * by anyone else even if a route forgets to check.
 */
module.exports = (db) => {
    const projectsCol = db.collection("projects");
    const projection = { _id: 0 };

    /**
     * Get all projects belonging to a user.
     */
    const getProjects = async (ownerid) =>
        projectsCol.find({ ownerid }, { projection }).toArray();

    /**
     * Get one of a user's projects by id.
     */
    const getProject = async (id, ownerid) =>
        projectsCol.findOne({ id, ownerid }, { projection });

    /**
     * Create a new project. Copied because the driver adds _id to its input.
     */
    const createProject = async (project) =>
        projectsCol.insertOne({ ...project });

    /**
     * Update one of a user's projects. Returns false if there is no match.
     */
    const updateProject = async (id, ownerid, { profit, daysWorked }) => {
        const result = await projectsCol.updateOne(
            { id, ownerid },
            { $set: { profit, daysWorked } }
        );
        return result.matchedCount > 0;
    };

    /**
     * Delete one of a user's projects. Returns false if there is no match.
     */
    const deleteProject = async (id, ownerid) => {
        const result = await projectsCol.deleteOne({ id, ownerid });
        return result.deletedCount > 0;
    };

    return {
        getProjects,
        getProject,
        createProject,
        updateProject,
        deleteProject,
    };
};
