import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AdminLeaderboardPage, StudentLeaderboardPage } from '@/pages/student/StudentLeaderboardPage';

const mock = vi.hoisted(() => ({
  user: {id:'student',board_class:'9th SSC',role:'student'},
  getLeaderboardConsent: vi.fn(),
  listRankingCatalog: vi.fn(),
  listRankingHistory: vi.fn(),
}));
vi.mock('@/context/AuthContext',()=>({useAuth:()=>({user:mock.user})}));
vi.mock('@/services/dataService',()=>({getDataService:()=>mock}));
const catalog=[
  {exam_id:'old-geo',subject:'Geography',exam_title:'Geography Test 1',published_at:'2027-01-01T12:00:00Z'},
  {exam_id:'recent-maths',subject:'Maths',exam_title:'Maths Test 2',published_at:'2027-01-02T12:00:00Z'},
  {exam_id:'old-maths',subject:'Maths',exam_title:'Maths Test 1',published_at:'2027-01-01T12:00:00Z'},
];

beforeEach(()=>{
  vi.clearAllMocks();
  mock.user={id:'student',board_class:'9th SSC',role:'student'};
  mock.getLeaderboardConsent.mockResolvedValue(false);
  mock.listRankingCatalog.mockResolvedValue(catalog);
  mock.listRankingHistory.mockResolvedValue([{rank:1,full_name:'Demo Student'}]);
});
afterEach(cleanup);

describe('ranking history filters',()=>{
  it('student only sees published subject options and selects a previous test',async()=>{
    render(<MemoryRouter><StudentLeaderboardPage/></MemoryRouter>);
    await screen.findByRole('option',{name:'Maths'});
    expect(screen.queryByRole('option',{name:'Physics'})).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Subject'),{target:{value:'Maths'}});
    expect(screen.queryByRole('option',{name:/Geography Test 1/})).not.toBeInTheDocument();
    expect(screen.getByLabelText('Test / history')).toHaveValue('recent-maths');
    fireEvent.change(screen.getByLabelText('Test / history'),{target:{value:'old-maths'}});
    await waitFor(()=>expect(mock.listRankingHistory).toHaveBeenLastCalledWith({standard:'9',subject:'Maths',examId:'old-maths',visibleOnly:true}));
    expect(await screen.findByText('Demo Student')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Standard'),{target:{value:'10'}});
    expect(screen.getByText(/only your recorded standard/)).toBeInTheDocument();
    expect(mock.listRankingCatalog).not.toHaveBeenCalledWith('10');
  });
  it('admin selects a standard and can toggle student-visible rankings',async()=>{
    mock.user={id:'admin',board_class:'Administration',role:'admin'};
    render(<MemoryRouter><AdminLeaderboardPage/></MemoryRouter>);
    fireEvent.change(screen.getByLabelText('Standard'),{target:{value:'10'}});
    await screen.findByRole('option',{name:'Maths'});
    await waitFor(()=>expect(mock.listRankingHistory).toHaveBeenLastCalledWith({standard:'10',subject:undefined,examId:undefined,visibleOnly:false}));
    fireEvent.click(screen.getByRole('checkbox',{name:/Student-visible names only/}));
    await waitFor(()=>expect(mock.listRankingHistory).toHaveBeenLastCalledWith({standard:'10',subject:undefined,examId:undefined,visibleOnly:true}));
  });
});
