package com.smtv.dashboard.etl.schedule;

import com.smtv.dashboard.etl.poll.FilePollingJob;
import org.quartz.CronScheduleBuilder;
import org.quartz.JobBuilder;
import org.quartz.JobDetail;
import org.quartz.SimpleScheduleBuilder;
import org.quartz.Trigger;
import org.quartz.TriggerBuilder;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Registers the {@link FilePollingJob} triggers ONLY when {@code smtv.etl.polling-enabled=true}
 * (deviation D5). When false (the default), no trigger exists, so the scheduler is idle and runs
 * happen solely via the manual rescan endpoint.
 *
 * <p>Four triggers drive the same job, each with a DISTINCT job key so {@code @DisallowConcurrentExecution}
 * only blocks a group from overlapping itself, not the others (so the four groups run concurrently):
 * <ul>
 *   <li>MEASUREMENT ({@code poll-interval-seconds}) — LOCAL IQC</li>
 *   <li>IPQC ({@code poll-interval-seconds}) — LOCAL IPQC, on its own thread so a slow IQC listing can't
 *       head-of-line-block the IPQC polls (and vice versa)</li>
 *   <li>ONEDRIVE ({@code poll-interval-seconds}) — the OneDrive OQC sources, on their own thread so their
 *       slow first-run delta crawl can't block the LOCAL polls</li>
 *   <li>REFERENCE ({@code slow-poll-interval-seconds}) — Mold + Claim/BTCL</li>
 * </ul>
 */
@Configuration
@ConditionalOnProperty(prefix = "smtv.etl", name = "polling-enabled", havingValue = "true")
public class QuartzConfig {

    @Bean
    public JobDetail pollingJobDetail() {
        return JobBuilder.newJob(FilePollingJob.class)
            .withIdentity("etlPollingJob")
            .usingJobData(FilePollingJob.GROUP_KEY, FilePollingJob.GROUP_MEASUREMENT)
            .storeDurably()
            .build();
    }

    @Bean
    public Trigger pollingTrigger(JobDetail pollingJobDetail, EtlProperties props) {
        return TriggerBuilder.newTrigger()
            .forJob(pollingJobDetail)
            .withIdentity("etlPollingTrigger")
            .withSchedule(SimpleScheduleBuilder.simpleSchedule()
                .withIntervalInSeconds(props.pollIntervalSeconds())
                .repeatForever())
            .build();
    }

    @Bean
    public JobDetail onedrivePollingJobDetail() {
        return JobBuilder.newJob(FilePollingJob.class)
            .withIdentity("etlOnedrivePollingJob")
            .usingJobData(FilePollingJob.GROUP_KEY, FilePollingJob.GROUP_ONEDRIVE)
            .storeDurably()
            .build();
    }

    @Bean
    public Trigger onedrivePollingTrigger(JobDetail onedrivePollingJobDetail, EtlProperties props) {
        return TriggerBuilder.newTrigger()
            .forJob(onedrivePollingJobDetail)
            .withIdentity("etlOnedrivePollingTrigger")
            .withSchedule(SimpleScheduleBuilder.simpleSchedule()
                .withIntervalInSeconds(props.pollIntervalSeconds())
                .repeatForever())
            .build();
    }

    @Bean
    public JobDetail ipqcPollingJobDetail() {
        return JobBuilder.newJob(FilePollingJob.class)
            .withIdentity("etlIpqcPollingJob")
            .usingJobData(FilePollingJob.GROUP_KEY, FilePollingJob.GROUP_IPQC)
            .storeDurably()
            .build();
    }

    @Bean
    public Trigger ipqcPollingTrigger(JobDetail ipqcPollingJobDetail, EtlProperties props) {
        return TriggerBuilder.newTrigger()
            .forJob(ipqcPollingJobDetail)
            .withIdentity("etlIpqcPollingTrigger")
            .withSchedule(SimpleScheduleBuilder.simpleSchedule()
                .withIntervalInSeconds(props.pollIntervalSeconds())
                .repeatForever())
            .build();
    }

    @Bean
    public JobDetail slowPollingJobDetail() {
        return JobBuilder.newJob(FilePollingJob.class)
            .withIdentity("etlSlowPollingJob")
            .usingJobData(FilePollingJob.GROUP_KEY, FilePollingJob.GROUP_REFERENCE)
            .storeDurably()
            .build();
    }

    @Bean
    public Trigger slowPollingTrigger(JobDetail slowPollingJobDetail, EtlProperties props) {
        return TriggerBuilder.newTrigger()
            .forJob(slowPollingJobDetail)
            .withIdentity("etlSlowPollingTrigger")
            .withSchedule(SimpleScheduleBuilder.simpleSchedule()
                .withIntervalInSeconds(props.slowPollIntervalSeconds())
                .repeatForever())
            .build();
    }

    @Bean
    public JobDetail deltaResyncJobDetail() {
        return JobBuilder.newJob(DeltaResyncJob.class)
            .withIdentity("etlDeltaResyncJob").storeDurably().build();
    }

    @Bean
    public Trigger deltaResyncTrigger(JobDetail deltaResyncJobDetail) {
        return TriggerBuilder.newTrigger()
            .forJob(deltaResyncJobDetail)
            .withIdentity("etlDeltaResyncTrigger")
            .withSchedule(CronScheduleBuilder.cronSchedule("0 0 2 * * ?"))
            .build();
    }
}
