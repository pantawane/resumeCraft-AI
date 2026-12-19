import type { EditProps, Project } from '../types'
import { Plus, Trash2 } from 'lucide-react';
const ProjectForm = ({data, onChange}: EditProps<Project[]>) => {

    const addProject = () => {
        const newProject = {
            name: "",
            type: "",
            description: "",
        };
        onChange([...data, newProject])
    }

    const removeProject = (index: number)=> {
        const updated = data.filter((_, i )=> i !== index);
        onChange(updated);
    }

    const updateProject = <K extends keyof Project>(index: number, field: K, value: Project[K])=> {
        const updated = [...data];
        updated[index] = {...updated[index], [field]: value}
        onChange(updated);
    }

  return (
    <div >
         <div className='flex items-center justify-between'>
            <div>
                <h3 className='flex items-center gap-2 text-lg font-semibold
                text-gray-900'>Projects</h3>
                <p className='text-sm text-gray-500'> Add your projects</p>

            </div>
            <button onClick={addProject} className='flex items-center gap-2 px-3 py-1 text-sm bg-green-100
            text-green-700 rounded-lg hover:bg-purple-200 transition-colors'>
                <Plus className='size-4'/>
                Add Project
            </button>
        </div>

            <div className='space-y-4 mt-6'>
                {data.map((project, index)=> (
                    <div key={index} className='p-4 border border-gray-200 rounded-lg
                    space-y-3'>
                        <div className='flex justify-between items-start'>
                            <h4>Project #{index + 1}</h4>
                            <button onClick={()=> removeProject(index)}
                                className='text-red-500 hover:text-red-700
                                transition-colors'>
                                    <Trash2 className='size-4'/>

                            </button>

                        </div>

                        <div className='grid gap-3'>

                            <input value={project.name || ""} onChange={(e)=>updateProject(index, "name", e.target.value)}
                             type="text" placeholder='Project Name' className='px-3 py-2
                            text-sm rounded-lg'/>

                            <input value={project.type || ""} onChange={(e)=>updateProject(index, "type", e.target.value)}
                             type="text" placeholder='Project Type' className='px-3 py-2 text-sm rounded-lg'/>

                            <input type="url" aria-label="Repository URL" placeholder="Repository URL"
                              value={project.repository ?? ''} onChange={e => updateProject(index, 'repository', e.target.value)} />
                            <input type="url" aria-label="Live demo URL" placeholder="Live demo URL"
                              value={project.demo ?? ''} onChange={e => updateProject(index, 'demo', e.target.value)} />
                            <input type="url" aria-label="Test suite URL" placeholder="Test suite URL"
                              value={project.tests_url ?? ''} onChange={e => updateProject(index, 'tests_url', e.target.value)} />
                            <textarea rows={4} value={project.description || ""} onChange={(e)=>updateProject(index, "description", e.target.value)}
                             placeholder='Describe your projects...' className='w-full px-3 py-2 text-sm rounded-lg resize-none'/>

                        </div>



                    </div>
                ))}

            </div>


    </div>
  )
}

export default ProjectForm
